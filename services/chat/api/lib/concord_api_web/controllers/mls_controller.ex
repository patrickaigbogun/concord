defmodule ConcordApiWeb.MlsController do
  use ConcordApiWeb, :controller
  use OpenApiSpex.ControllerSpecs

  alias ConcordApi.Mls
  alias ConcordApi.Spaces

  tags ["MLS"]

  operation :upload_key_packages,
    summary: "Upload a batch of MLS KeyPackages for the authenticated user",
    request_body: {"KeyPackages batch", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{
        device_id: %OpenApiSpex.Schema{type: :string, default: "primary"},
        cipher_suite: %OpenApiSpex.Schema{type: :string},
        key_packages: %OpenApiSpex.Schema{type: :array, items: %OpenApiSpex.Schema{type: :string}}
      },
      required: [:cipher_suite, :key_packages]
    }},
    responses: [
      created: {"Uploaded count", "application/json", %OpenApiSpex.Schema{type: :object}},
      unauthorized: {"Unauthorized", "application/json", %OpenApiSpex.Schema{type: :object}},
      unprocessable_entity: {"Validation error", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def upload_key_packages(conn, params) do
    user_id = conn.assigns[:current_user_id]

    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      device_id = params["device_id"] || "primary"
      cipher_suite = params["cipher_suite"]
      packages = params["key_packages"] || params["packages"] || params["packages_b64"]

      case Mls.upload_key_packages(user_id, device_id, cipher_suite, packages) do
        {:ok, result} ->
          conn |> put_status(:created) |> json(result)

        {:error, reason} ->
          conn |> put_status(:unprocessable_entity) |> json(%{error: to_string(reason)})
      end
    end
  end

  operation :key_package_count,
    summary: "Return the count of unconsumed KeyPackages for the authenticated user",
    responses: [
      ok: {"Unconsumed count", "application/json", %OpenApiSpex.Schema{type: :object}},
      unauthorized: {"Unauthorized", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def key_package_count(conn, _params) do
    user_id = conn.assigns[:current_user_id]

    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      count = Mls.count_unconsumed_key_packages(user_id)
      json(conn, %{count: count})
    end
  end

  operation :claim_key_package,
    summary: "Atomically claim one unconsumed KeyPackage for a target user",
    request_body: {"Claim target", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{
        user_id: %OpenApiSpex.Schema{type: :string, format: :uuid}
      },
      required: [:user_id]
    }},
    responses: [
      ok: {"Claimed KeyPackage", "application/json", %OpenApiSpex.Schema{type: :object}},
      unauthorized: {"Unauthorized", "application/json", %OpenApiSpex.Schema{type: :object}},
      not_found: {"No key packages available", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def claim_key_package(conn, params) do
    user_id = conn.assigns[:current_user_id]
    target_user_id = params["user_id"] || params["target_user_id"]

    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})

      is_nil(target_user_id) or target_user_id == "" ->
        conn |> put_status(:bad_request) |> json(%{error: "user_id is required"})

      true ->
        case Mls.claim_key_package(target_user_id) do
          {:ok, key_package} ->
            json(conn, key_package)

          {:error, :no_key_packages} ->
            conn |> put_status(:not_found) |> json(%{error: "No unconsumed key packages available"})

          {:error, :invalid_id} ->
            conn |> put_status(:bad_request) |> json(%{error: "Invalid user_id"})

          {:error, %Ecto.Changeset{} = changeset} ->
            conn
            |> put_status(:unprocessable_entity)
            |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
        end
    end
  end

  operation :publish_commit,
    summary: "Publish an MLS Commit and optional Welcome messages for a Space",
    parameters: [
      space_id: [in: :path, description: "Space ID", type: :string, required: true]
    ],
    request_body: {"MLS Commit and Welcomes", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{
        commit_b64: %OpenApiSpex.Schema{type: :string},
        epoch: %OpenApiSpex.Schema{type: :integer},
        welcomes: %OpenApiSpex.Schema{
          type: :array,
          items: %OpenApiSpex.Schema{
            type: :object,
            properties: %{
              recipient_id: %OpenApiSpex.Schema{type: :string, format: :uuid},
              welcome_b64: %OpenApiSpex.Schema{type: :string}
            },
            required: [:recipient_id, :welcome_b64]
          }
        }
      },
      required: [:commit_b64, :epoch]
    }},
    responses: [
      created: {"Published commit", "application/json", %OpenApiSpex.Schema{type: :object}},
      unauthorized: {"Unauthorized", "application/json", %OpenApiSpex.Schema{type: :object}},
      forbidden: {"Forbidden", "application/json", %OpenApiSpex.Schema{type: :object}},
      unprocessable_entity: {"Validation error", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def publish_commit(conn, %{"space_id" => space_id} = params) do
    user_id = conn.assigns[:current_user_id]
    commit_b64 = params["commit_b64"] || params["commit"]
    epoch = parse_epoch(params["epoch"])
    welcomes = params["welcomes"] || []

    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})

      not Spaces.is_space_member?(space_id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Not a member of this Space"})

      not (is_binary(commit_b64) and byte_size(commit_b64) > 0) ->
        conn |> put_status(:unprocessable_entity) |> json(%{error: "commit_b64 is required"})

      is_nil(epoch) ->
        conn |> put_status(:unprocessable_entity) |> json(%{error: "epoch must be a non-negative integer"})

      not is_list(welcomes) ->
        conn |> put_status(:unprocessable_entity) |> json(%{error: "welcomes must be a list"})

      true ->
        case Mls.publish_commit_and_welcomes(space_id, user_id, commit_b64, epoch, welcomes) do
          {:ok, %{message: message, welcomes: inserted_welcomes}} ->
            ConcordApiWeb.Endpoint.broadcast!("space:#{space_id}", "mls_commit", %{
              id: message.id,
              space_id: message.space_id,
              author_id: message.author_id,
              sender_id: message.author_id,
              author: message.author && %{
                id: message.author.id,
                username: message.author.username,
                display_name: message.author.display_name,
                avatar_url: message.author.avatar_url
              },
              content: message.content,
              commit_b64: message.content,
              type: message.type,
              is_encrypted: message.is_encrypted,
              mls_epoch: message.mls_epoch,
              epoch: message.mls_epoch,
              mls_kind: message.mls_kind,
              inserted_at: message.inserted_at
            })

            conn
            |> put_status(:created)
            |> json(%{
              message: message,
              welcomes_count: length(inserted_welcomes)
            })

          {:error, %Ecto.Changeset{} = changeset} ->
            conn
            |> put_status(:unprocessable_entity)
            |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})

          {:error, reason} ->
            conn |> put_status(:unprocessable_entity) |> json(%{error: to_string(reason)})
        end
    end
  end

  operation :list_welcomes,
    summary: "List pending MLS Welcome messages for the authenticated user",
    responses: [
      ok: {"Pending welcomes", "application/json", %OpenApiSpex.Schema{type: :array, items: %OpenApiSpex.Schema{type: :object}}},
      unauthorized: {"Unauthorized", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def list_welcomes(conn, _params) do
    user_id = conn.assigns[:current_user_id]

    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      welcomes = Mls.list_pending_welcomes(user_id)
      json(conn, welcomes)
    end
  end

  operation :ack_welcome,
    summary: "Acknowledge and permanently delete an MLS Welcome message",
    parameters: [
      id: [in: :path, description: "Welcome ID", type: :string, required: true]
    ],
    responses: [
      ok: {"Welcome acknowledged and deleted", "application/json", %OpenApiSpex.Schema{type: :object}},
      unauthorized: {"Unauthorized", "application/json", %OpenApiSpex.Schema{type: :object}},
      forbidden: {"Forbidden", "application/json", %OpenApiSpex.Schema{type: :object}},
      not_found: {"Welcome not found", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def ack_welcome(conn, %{"id" => welcome_id}) do
    user_id = conn.assigns[:current_user_id]

    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      case Mls.ack_welcome(welcome_id, user_id) do
        {:ok, _welcome} ->
          json(conn, %{status: "acknowledged", id: welcome_id})

        {:error, :not_found} ->
          conn |> put_status(:not_found) |> json(%{error: "Welcome not found"})

        {:error, :forbidden} ->
          conn |> put_status(:forbidden) |> json(%{error: "Not authorized to acknowledge this welcome"})
      end
    end
  end

  defp parse_epoch(epoch) when is_integer(epoch) and epoch >= 0, do: epoch

  defp parse_epoch(epoch) when is_binary(epoch) do
    case Integer.parse(epoch) do
      {val, ""} when val >= 0 -> val
      _ -> nil
    end
  end

  defp parse_epoch(_), do: nil
end
