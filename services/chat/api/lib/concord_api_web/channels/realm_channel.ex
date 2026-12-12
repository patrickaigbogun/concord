defmodule ConcordApiWeb.RealmChannel do
  use ConcordApiWeb, :channel

  alias ConcordApi.Realms

  @impl true
  def join("realm:" <> realm_id, _payload, socket) do
    user_id = socket.assigns[:user_id]

    cond do
      is_nil(user_id) ->
        {:error, %{reason: "Authentication required"}}

      is_nil(Realms.get_realm(realm_id)) ->
        {:error, %{reason: "Realm not found"}}

      not Realms.is_realm_member?(realm_id, user_id) ->
        {:error, %{reason: "Forbidden: Not a member of this Realm"}}

      true ->
        socket = assign(socket, :realm_id, realm_id)
        {:ok, %{status: "connected", realm_id: realm_id}, socket}
    end
  end

  @impl true
  def handle_in("admit_member", %{"user_id" => target_user_id}, socket) do
    realm_id = socket.assigns.realm_id
    curator_id = socket.assigns[:user_id]

    if curator_id && Realms.is_realm_curator?(realm_id, curator_id) do
      case Realms.admit_member(realm_id, target_user_id) do
        {:ok, member} ->
          broadcast!(socket, "member_admitted", %{
            realm_id: realm_id,
            user_id: target_user_id,
            status: member.status
          })
          {:reply, {:ok, %{status: "admitted"}}, socket}

        {:error, reason} ->
          {:reply, {:error, %{reason: inspect(reason)}}, socket}
      end
    else
      {:reply, {:error, %{reason: "Forbidden: Curator required"}}, socket}
    end
  end
end
