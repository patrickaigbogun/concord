defmodule ConcordApiWeb.RealmController do
  use ConcordApiWeb, :controller
  use OpenApiSpex.ControllerSpecs

  alias ConcordApi.Realms
  alias ConcordApiWeb.Schemas

  tags ["Realms"]

  operation :index,
    summary: "List all realms",
    responses: [
      ok: {"Realms list", "application/json", %OpenApiSpex.Schema{type: :array, items: Schemas.Realm}}
    ]

  def index(conn, _params) do
    user_id = conn.assigns[:current_user_id]
    realms = if user_id, do: Realms.list_user_realms(user_id), else: []
    json(conn, realms)
  end

  operation :create,
    summary: "Create a new Realm",
    parameters: [
      user_id: [in: :header, description: "Creator User ID", type: :string, required: true]
    ],
    request_body: {"Realm attributes", "application/json", Schemas.CreateRealmRequest},
    responses: [
      created: {"Created Realm", "application/json", Schemas.Realm},
      unprocessable_entity: {"Validation errors", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def create(conn, params) do
    user_id = conn.assigns[:current_user_id]

    if user_id do
      case Realms.create_realm(params, user_id) do
        {:ok, realm} ->
          conn |> put_status(:created) |> json(realm)
        {:error, changeset} ->
          conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    else
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    end
  end

  operation :show,
    summary: "Get Realm by ID",
    parameters: [
      id: [in: :path, description: "Realm ID", type: :string, required: true]
    ],
    responses: [
      ok: {"Realm", "application/json", Schemas.Realm},
      not_found: {"Not found", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def show(conn, %{"id" => id}) do
    user_id = conn.assigns[:current_user_id]
    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Realms.is_realm_member?(id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Not a member of this Realm"})
      true ->
        case Realms.get_realm(id) do
          nil -> conn |> put_status(:not_found) |> json(%{error: "Realm not found"})
          realm -> json(conn, realm)
        end
    end
  end

  operation :join,
    summary: "Request admission to a Realm (enters Waiting Room)",
    parameters: [
      id: [in: :path, description: "Realm ID", type: :string, required: true]
    ],
    request_body: {"Join request", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{user_id: %OpenApiSpex.Schema{type: :string}},
      required: [:user_id]
    }},
    responses: [
      ok: {"Waiting room admission request", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def join(conn, %{"id" => realm_id}) do
    user_id = conn.assigns[:current_user_id]

    if user_id do
      case Realms.request_realm_admission(realm_id, user_id) do
        {:ok, member} -> json(conn, member)
        {:error, changeset} ->
          conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    else
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    end
  end

  operation :admit,
    summary: "Admit a user from the Realm waiting room to active membership",
    parameters: [
      id: [in: :path, description: "Realm ID", type: :string, required: true]
    ],
    request_body: {"Admit user parameters", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{user_id: %OpenApiSpex.Schema{type: :string}},
      required: [:user_id]
    }},
    responses: [
      ok: {"Admitted member", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def admit(conn, %{"id" => realm_id, "user_id" => target_user_id}) do
    curator_id = conn.assigns[:current_user_id]

    cond do
      is_nil(curator_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})

      not Realms.is_realm_curator?(realm_id, curator_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Only Realm curators can admit members"})

      true ->
        case Realms.admit_member(realm_id, target_user_id) do
          {:ok, member} -> json(conn, member)
          {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Waiting room entry not found"})
          {:error, changeset} ->
            conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
        end
    end
  end

  operation :add_space,
    summary: "Federate / add an existing Space to this Realm",
    parameters: [
      id: [in: :path, description: "Realm ID", type: :string, required: true]
    ],
    request_body: {"Add space request", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{space_id: %OpenApiSpex.Schema{type: :string}},
      required: [:space_id]
    }},
    responses: [
      ok: {"Updated Space", "application/json", Schemas.Space}
    ]

  def add_space(conn, %{"id" => realm_id, "space_id" => space_id}) do
    user_id = conn.assigns[:current_user_id]
    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Realms.is_realm_curator?(realm_id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Only Realm Curators can add Spaces"})
      true ->
        case Realms.add_space_to_realm(realm_id, space_id) do
          {:ok, space} -> json(conn, space)
          {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Space not found"})
          {:error, changeset} ->
            conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
        end
    end
  end

  operation :agree_rules,
    summary: "Explicitly accept Realm rules checklist for a Space",
    parameters: [
      id: [in: :path, description: "Realm ID", type: :string, required: true],
      space_id: [in: :path, description: "Space ID", type: :string, required: true]
    ],
    request_body: {"Agreed rule IDs", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{agreed_rules: %OpenApiSpex.Schema{type: :array, items: %OpenApiSpex.Schema{type: :string}}},
      required: [:agreed_rules]
    }},
    responses: [
      ok: {"Updated Space with agreed rules", "application/json", Schemas.Space}
    ]

  def agree_rules(conn, %{"id" => realm_id, "space_id" => space_id, "agreed_rules" => agreed_rules}) do
    user_id = conn.assigns[:current_user_id]
    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not (Realms.is_realm_curator?(realm_id, user_id) or ConcordApi.Spaces.is_space_curator?(space_id, user_id)) ->
        conn |> put_status(:forbidden) |> json(%{error: "Only Curators can accept Realm rules"})
      true ->
        case Realms.agree_to_realm_rules(space_id, agreed_rules) do
          {:ok, space} -> json(conn, space)
          {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Space not found"})
          {:error, changeset} ->
            conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
        end
    end
  end

  def update(conn, %{"id" => realm_id} = params) do
    curator_id = conn.assigns[:current_user_id]
    cond do
      is_nil(curator_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Realms.is_realm_curator?(realm_id, curator_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Only Realm Curators can update settings"})
      true ->
        case Realms.get_realm(realm_id) do
          nil ->
            conn |> put_status(:not_found) |> json(%{error: "Realm not found"})
          realm ->
            allowed = Map.take(params, ["name", "description", "visibility", "allow_ghosts", "icon_url", "banner_url"])
            case Realms.update_realm(realm, allowed) do
              {:ok, updated} -> json(conn, updated)
              {:error, changeset} ->
                conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
            end
        end
    end
  end

  def members(conn, %{"id" => realm_id}) do
    user_id = conn.assigns[:current_user_id]
    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Realms.is_realm_member?(realm_id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Not a member of this Realm"})
      true ->
        list =
          Realms.list_realm_members(realm_id)
          |> Enum.map(fn m ->
            %{
              realm_id: m.realm_id,
              user_id: m.user_id,
              is_curator: m.is_curator,
              status: m.status,
              admitted_at: m.admitted_at,
              user: m.user && %{
                id: m.user.id,
                username: m.user.username,
                display_name: m.user.display_name,
                avatar_url: m.user.avatar_url
              }
            }
          end)
        json(conn, list)
    end
  end

  def invite(conn, %{"id" => realm_id} = params) do
    curator_id = conn.assigns[:current_user_id]
    is_curator = params["is_curator"] == true

    cond do
      is_nil(curator_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Realms.is_realm_curator?(realm_id, curator_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Only Realm Curators can invite members"})
      true ->
        target_user =
          cond do
            is_binary(params["user_id"]) and params["user_id"] != "" ->
              ConcordApi.Accounts.get_user(params["user_id"])
            is_binary(params["username"]) and params["username"] != "" ->
              ConcordApi.Accounts.get_user_by_username(String.trim_leading(String.trim(params["username"]), "@"))
            true ->
              nil
          end

        case target_user do
          nil ->
            conn |> put_status(:not_found) |> json(%{error: "User not found"})
          user ->
            case Realms.invite_member(realm_id, user.id, is_curator) do
              {:ok, member} ->
                conn
                |> put_status(:created)
                |> json(%{
                  realm_id: member.realm_id,
                  user_id: member.user_id,
                  is_curator: member.is_curator,
                  status: member.status,
                  admitted_at: member.admitted_at,
                  user: %{
                    id: user.id,
                    username: user.username,
                    display_name: user.display_name,
                    avatar_url: user.avatar_url
                  }
                })
              {:error, changeset} ->
                conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
            end
        end
    end
  end

  def update_member(conn, %{"id" => realm_id, "user_id" => target_user_id} = params) do
    curator_id = conn.assigns[:current_user_id]
    cond do
      is_nil(curator_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Realms.is_realm_curator?(realm_id, curator_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Only Realm Curators can update member roles"})
      true ->
        attrs = Map.take(params, ["is_curator", "status"])
        case Realms.update_member(realm_id, target_user_id, attrs) do
          {:ok, member} -> json(conn, member)
          {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Member not found"})
          {:error, changeset} ->
            conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
        end
    end
  end

  def remove_member(conn, %{"id" => realm_id, "user_id" => target_user_id}) do
    curator_id = conn.assigns[:current_user_id]
    cond do
      is_nil(curator_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Realms.is_realm_curator?(realm_id, curator_id) and curator_id != target_user_id ->
        conn |> put_status(:forbidden) |> json(%{error: "Only Realm Curators can remove members"})
      true ->
        case Realms.remove_member(realm_id, target_user_id) do
          {:ok, _} -> json(conn, %{removed: true, user_id: target_user_id})
          {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Member not found"})
        end
    end
  end

  def my_invites(conn, _params) do
    user_id = conn.assigns[:current_user_id]
    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      invites =
        Realms.list_user_invites(user_id)
        |> Enum.map(fn m ->
          %{
            realm_id: m.realm_id,
            is_curator: m.is_curator,
            status: m.status,
            invited_at: m.inserted_at,
            realm: m.realm && %{
              id: m.realm.id,
              name: m.realm.name,
              slug: m.realm.slug,
              description: m.realm.description,
              icon_url: m.realm.icon_url,
              banner_url: m.realm.banner_url
            }
          }
        end)
      json(conn, invites)
    end
  end

  def accept_invite(conn, %{"id" => realm_id}) do
    user_id = conn.assigns[:current_user_id]
    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      case Realms.respond_to_invite(realm_id, user_id, :accept) do
        {:ok, member} ->
          realm = Realms.get_realm(realm_id)
          json(conn, %{accepted: true, member: member, realm: realm})
        {:error, :not_found} ->
          conn |> put_status(:not_found) |> json(%{error: "Invite not found"})
        {:error, changeset} ->
          conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    end
  end

  def decline_invite(conn, %{"id" => realm_id}) do
    user_id = conn.assigns[:current_user_id]
    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      case Realms.respond_to_invite(realm_id, user_id, :decline) do
        {:ok, _member} ->
          json(conn, %{declined: true, realm_id: realm_id})
        {:error, :not_found} ->
          conn |> put_status(:not_found) |> json(%{error: "Invite not found"})
        {:error, changeset} ->
          conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    end
  end
end
