defmodule ConcordApi.Mls do
  @moduledoc """
  The MLS Delivery Service context managing KeyPackages, MLS Commits, and Welcome messages
  for end-to-end encrypted Spaces.
  """

  import Ecto.Query, warn: false
  alias ConcordApi.Repo
  alias ConcordApi.Mls.{KeyPackage, Welcome}
  alias ConcordApi.Conversations.Message

  @max_batch_size 100
  @max_unconsumed_per_device 200

  @doc """
  Uploads a batch of MLS KeyPackages for a user/device.
  Caps batch size at #{@max_batch_size} and trims excess old unconsumed packages
  over #{@max_unconsumed_per_device} per user/device.
  """
  def upload_key_packages(user_id, device_id, cipher_suite, packages_b64)
      when is_binary(user_id) and is_binary(cipher_suite) and is_list(packages_b64) do
    device_id =
      case device_id do
        d when is_binary(d) and byte_size(d) > 0 -> d
        _ -> "primary"
      end

    valid_packages =
      packages_b64
      |> Enum.filter(&(is_binary(&1) and byte_size(&1) > 0))
      |> Enum.take(@max_batch_size)

    cond do
      byte_size(cipher_suite) == 0 ->
        {:error, :invalid_cipher_suite}

      valid_packages == [] ->
        {:error, :empty_packages}

      true ->
        Repo.transaction(fn ->
          now = DateTime.utc_now()

          rows =
            Enum.map(valid_packages, fn pkg_b64 ->
              %{
                id: Ecto.UUID.generate(),
                user_id: user_id,
                device_id: device_id,
                cipher_suite: cipher_suite,
                key_package_b64: pkg_b64,
                consumed_at: nil,
                inserted_at: now,
                updated_at: now
              }
            end)

          {inserted_count, _} = Repo.insert_all(KeyPackage, rows)

          excess_ids =
            from(kp in KeyPackage,
              where:
                kp.user_id == ^user_id and kp.device_id == ^device_id and is_nil(kp.consumed_at),
              order_by: [desc: kp.inserted_at, desc: kp.id],
              offset: ^@max_unconsumed_per_device,
              select: kp.id
            )
            |> Repo.all()

          if excess_ids != [] do
            from(kp in KeyPackage, where: kp.id in ^excess_ids)
            |> Repo.delete_all()
          end

          remaining = count_unconsumed_key_packages(user_id)
          %{inserted: inserted_count, count: remaining}
        end)
    end
  end

  def upload_key_packages(_user_id, _device_id, _cipher_suite, _packages_b64) do
    {:error, :invalid_arguments}
  end

  @doc """
  Atomically claims the oldest unconsumed KeyPackage for `target_user_id` using
  `FOR UPDATE SKIP LOCKED`, marks it consumed, and returns `{:ok, key_package}` or
  `{:error, :no_key_packages}`.
  """
  def claim_key_package(target_user_id) when is_binary(target_user_id) do
    case Ecto.UUID.cast(target_user_id) do
      :error ->
        {:error, :invalid_id}

      {:ok, valid_user_id} ->
        Repo.transaction(fn ->
          query =
            from(kp in KeyPackage,
              where: kp.user_id == ^valid_user_id and is_nil(kp.consumed_at),
              order_by: [asc: kp.inserted_at, asc: kp.id],
              limit: 1,
              lock: "FOR UPDATE SKIP LOCKED"
            )

          case Repo.one(query) do
            nil ->
              Repo.rollback(:no_key_packages)

            kp ->
              case kp
                   |> KeyPackage.changeset(%{consumed_at: DateTime.utc_now()})
                   |> Repo.update() do
                {:ok, updated} -> updated
                {:error, changeset} -> Repo.rollback(changeset)
              end
          end
        end)
    end
  end

  def claim_key_package(_), do: {:error, :invalid_id}

  @doc """
  Returns the integer count of unconsumed KeyPackages for `user_id`.
  """
  def count_unconsumed_key_packages(user_id) when is_binary(user_id) do
    from(kp in KeyPackage,
      where: kp.user_id == ^user_id and is_nil(kp.consumed_at),
      select: count(kp.id)
    )
    |> Repo.one()
  end

  @doc """
  Atomically inserts an MLS Commit as an encrypted system message and inserts each
  associated Welcome message into `mls_welcomes`.
  """
  def publish_commit_and_welcomes(space_id, sender_id, commit_b64, epoch, welcomes_list)
      when is_binary(space_id) and is_binary(sender_id) and is_binary(commit_b64) and
             is_integer(epoch) and is_list(welcomes_list) do
    Repo.transaction(fn ->
      commit_attrs = %{
        space_id: space_id,
        author_id: sender_id,
        content: commit_b64,
        type: "system",
        is_encrypted: true,
        mls_epoch: epoch,
        mls_kind: "commit"
      }

      message =
        case %Message{} |> Message.changeset(commit_attrs) |> Repo.insert() do
          {:ok, msg} -> Repo.preload(msg, [:author, :reactions])
          {:error, changeset} -> Repo.rollback(changeset)
        end

      welcomes =
        Enum.map(welcomes_list, fn item ->
          {recipient_id, welcome_b64} = extract_welcome_pair(item)

          welcome_attrs = %{
            space_id: space_id,
            recipient_id: recipient_id,
            sender_id: sender_id,
            epoch: epoch,
            welcome_b64: welcome_b64
          }

          case %Welcome{} |> Welcome.changeset(welcome_attrs) |> Repo.insert() do
            {:ok, welcome} -> welcome
            {:error, changeset} -> Repo.rollback(changeset)
          end
        end)

      %{message: message, welcomes: welcomes}
    end)
  end

  def publish_commit_and_welcomes(_space_id, _sender_id, _commit_b64, _epoch, _welcomes_list) do
    {:error, :invalid_arguments}
  end

  @doc """
  Lists undelivered Welcome messages for `user_id`, ordered by `inserted_at`.
  """
  def list_pending_welcomes(user_id) when is_binary(user_id) do
    from(w in Welcome,
      where: w.recipient_id == ^user_id and is_nil(w.delivered_at),
      order_by: [asc: w.inserted_at, asc: w.id]
    )
    |> Repo.all()
  end

  @doc """
  Verifies `recipient_id == user_id` and immediately deletes the Welcome row from
  `mls_welcomes` so zero ciphertext remains on the server.
  """
  def ack_welcome(welcome_id, user_id) when is_binary(welcome_id) and is_binary(user_id) do
    case Ecto.UUID.cast(welcome_id) do
      :error ->
        {:error, :not_found}

      {:ok, valid_id} ->
        case Repo.get(Welcome, valid_id) do
          nil ->
            {:error, :not_found}

          %Welcome{recipient_id: ^user_id} = welcome ->
            Repo.delete(welcome)

          %Welcome{} ->
            {:error, :forbidden}
        end
    end
  end

  def ack_welcome(_, _), do: {:error, :not_found}

  defp extract_welcome_pair({recipient_id, welcome_b64}), do: {recipient_id, welcome_b64}

  defp extract_welcome_pair(%{"recipient_id" => recipient_id, "welcome_b64" => welcome_b64}),
    do: {recipient_id, welcome_b64}

  defp extract_welcome_pair(%{recipient_id: recipient_id, welcome_b64: welcome_b64}),
    do: {recipient_id, welcome_b64}

  defp extract_welcome_pair(_), do: {nil, nil}
end
