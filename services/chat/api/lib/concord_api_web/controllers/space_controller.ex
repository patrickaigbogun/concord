defmodule ConcordApiWeb.SpaceController do
  use ConcordApiWeb, :controller
  use OpenApiSpex.ControllerSpecs

  alias ConcordApi.Spaces
  alias ConcordApiWeb.Schemas

  tags ["Spaces"]

  operation :index,
    summary: "List spaces",
    parameters: [
      realm_id: [in: :query, description: "Filter by Realm ID", type: :string, required: false]
    ],
    responses: [
      ok: {"Spaces list", "application/json", %OpenApiSpex.Schema{type: :array, items: Schemas.Space}}
    ]

  def index(conn, %{"realm_id" => realm_id}) do
    user_id = conn.assigns[:current_user_id]
    spaces = Spaces.list_visible_realm_spaces(realm_id, user_id)
    json(conn, spaces)
  end

  def index(conn, _params) do
    user_id = conn.assigns[:current_user_id]
    spaces = if user_id, do: Spaces.list_user_spaces(user_id), else: []
    json(conn, spaces)
  end

  operation :create,
    summary: "Create a new Space",
    parameters: [
      user_id: [in: :header, description: "Creator User ID", type: :string, required: true]
    ],
    request_body: {"Space attributes", "application/json", Schemas.CreateSpaceRequest},
    responses: [
      created: {"Created Space", "application/json", Schemas.Space},
      unprocessable_entity: {"Validation errors", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def create(conn, params) do
    user_id = conn.assigns[:current_user_id]
    tag = params["tag"] || params["username"]

    if user_id do
      case Spaces.create_space(params, user_id, tag) do
        {:ok, space} ->
          conn |> put_status(:created) |> json(space)
        {:error, changeset} ->
          conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    else
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    end
  end

  operation :show,
    summary: "Get Space by ID",
    parameters: [
      id: [in: :path, description: "Space ID", type: :string, required: true]
    ],
    responses: [
      ok: {"Space", "application/json", Schemas.Space},
      not_found: {"Not found", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def show(conn, %{"id" => id}) do
    user_id = conn.assigns[:current_user_id]
    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Spaces.can_read_space?(id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Not a member of this Space"})
      true ->
        case Spaces.get_space(id) do
          nil -> conn |> put_status(:not_found) |> json(%{error: "Space not found"})
          space -> json(conn, space)
        end
    end
  end

  operation :join,
    summary: "Join a Space with an optional contextual tag",
    parameters: [
      id: [in: :path, description: "Space ID", type: :string, required: true]
    ],
    request_body: {"Join parameters", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{
        user_id: %OpenApiSpex.Schema{type: :string},
        tag: %OpenApiSpex.Schema{type: :string, description: "Contextual persona handle in this space"}
      },
      required: [:user_id]
    }},
    responses: [
      ok: {"Space membership", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def join(conn, %{"id" => space_id} = params) do
    user_id = conn.assigns[:current_user_id]
    tag = params["tag"]

    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Spaces.can_join_space?(space_id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Ask a Curator to invite you to this Space"})
      true ->
        case Spaces.join_space(space_id, user_id, tag) do
          {:ok, member} -> json(conn, member)
          {:error, changeset} ->
            conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
        end
    end
  end

  operation :update_identity,
    summary: "Update contextual tag/persona within a Space",
    parameters: [
      id: [in: :path, description: "Space ID", type: :string, required: true],
      user_id: [in: :header, description: "User ID", type: :string, required: true]
    ],
    request_body: {"Contextual identity overrides", "application/json", Schemas.ContextualIdentityRequest},
    responses: [
      ok: {"Updated persona", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def update_identity(conn, %{"id" => space_id} = params) do
    user_id = conn.assigns[:current_user_id]
    if user_id do
      case Spaces.update_contextual_identity(space_id, user_id, params) do
        {:ok, member} -> json(conn, member)
        {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Membership not found"})
        {:error, changeset} -> conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    else
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    end
  end

  defp can_curate_space?(space, user_id) do
    Spaces.is_space_curator?(space.id, user_id) or
      (space.realm_id != nil and ConcordApi.Realms.is_realm_curator?(space.realm_id, user_id))
  end

  def members(conn, %{"id" => space_id}) do
    user_id = conn.assigns[:current_user_id]
    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not Spaces.can_read_space?(space_id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Not a member of this Space"})
      true ->
        list =
          Spaces.list_space_members(space_id)
          |> Enum.map(fn m ->
            %{
              space_id: m.space_id,
              user_id: m.user_id,
              is_curator: m.is_curator,
              tag: m.tag,
              joined_at: m.joined_at,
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

  def invite(conn, %{"id" => space_id} = params) do
    curator_id = conn.assigns[:current_user_id]
    is_curator = params["is_curator"] == true

    case Spaces.get_space(space_id) do
      nil ->
        conn |> put_status(:not_found) |> json(%{error: "Space not found"})
      space ->
        cond do
          is_nil(curator_id) ->
            conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
          not can_curate_space?(space, curator_id) ->
            conn |> put_status(:forbidden) |> json(%{error: "Only Curators can invite members to this Space"})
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
                case Spaces.invite_member(space_id, user.id, is_curator, params["tag"]) do
                  {:ok, member} ->
                    conn
                    |> put_status(:created)
                    |> json(%{
                      space_id: member.space_id,
                      user_id: member.user_id,
                      is_curator: member.is_curator,
                      tag: member.tag,
                      joined_at: member.joined_at,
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
  end

  def update_member(conn, %{"id" => space_id, "user_id" => target_user_id} = params) do
    curator_id = conn.assigns[:current_user_id]
    case Spaces.get_space(space_id) do
      nil ->
        conn |> put_status(:not_found) |> json(%{error: "Space not found"})
      space ->
        cond do
          is_nil(curator_id) ->
            conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
          not can_curate_space?(space, curator_id) ->
            conn |> put_status(:forbidden) |> json(%{error: "Only Curators can update member roles"})
          true ->
            attrs = Map.take(params, ["is_curator", "tag"])
            case Spaces.update_member(space_id, target_user_id, attrs) do
              {:ok, member} -> json(conn, member)
              {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Member not found"})
              {:error, changeset} ->
                conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
            end
        end
    end
  end

  def remove_member(conn, %{"id" => space_id, "user_id" => target_user_id}) do
    curator_id = conn.assigns[:current_user_id]
    case Spaces.get_space(space_id) do
      nil ->
        conn |> put_status(:not_found) |> json(%{error: "Space not found"})
      space ->
        cond do
          is_nil(curator_id) ->
            conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
          not can_curate_space?(space, curator_id) and curator_id != target_user_id ->
            conn |> put_status(:forbidden) |> json(%{error: "Only Curators can remove members"})
          true ->
            case Spaces.remove_member(space_id, target_user_id) do
              {:ok, _} -> json(conn, %{removed: true, user_id: target_user_id})
              {:error, :not_found} -> conn |> put_status(:not_found) |> json(%{error: "Member not found"})
            end
        end
    end
  end
end
