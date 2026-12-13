defmodule ConcordApiWeb.MessageController do
  use ConcordApiWeb, :controller
  use OpenApiSpex.ControllerSpecs

  alias ConcordApi.Conversations
  alias ConcordApiWeb.Schemas

  tags ["Messages"]

  operation :index,
    summary: "List continuous chat messages with cursor pagination",
    parameters: [
      space_id: [in: :path, description: "Space ID", type: :string, required: true],
      before: [in: :query, description: "Cursor: return messages before this message ID", type: :string, required: false],
      after: [in: :query, description: "Cursor: return messages after this message ID", type: :string, required: false],
      limit: [in: :query, description: "Batch size limit (default: 50)", type: :integer, required: false]
    ],
    responses: [
      ok: {"Messages list", "application/json", %OpenApiSpex.Schema{type: :array, items: Schemas.Message}}
    ]

  def index(conn, %{"space_id" => space_id} = params) do
    user_id = conn.assigns[:current_user_id]
    cond do
      is_nil(user_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
      not ConcordApi.Spaces.can_read_space?(space_id, user_id) ->
        conn |> put_status(:forbidden) |> json(%{error: "Not a member of this Space"})
      true ->
        opts = [
          before: params["before"],
          after: params["after"],
          limit: if(params["limit"], do: String.to_integer(params["limit"]), else: 50)
        ]
        messages = Conversations.list_messages(space_id, opts)
        json(conn, messages)
    end
  end

  operation :create,
    summary: "Send a message to continuous chat stream",
    parameters: [
      space_id: [in: :path, description: "Space ID", type: :string, required: true],
      user_id: [in: :header, description: "Author User ID", type: :string, required: true]
    ],
    request_body: {"Message content", "application/json", Schemas.CreateMessageRequest},
    responses: [
      created: {"Created message", "application/json", Schemas.Message},
      unprocessable_entity: {"Validation errors", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def create(conn, %{"space_id" => space_id} = params) do
    author_id = conn.assigns[:current_user_id]

    cond do
      is_nil(author_id) ->
        conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})

      not ConcordApi.Spaces.is_space_member?(space_id, author_id) ->
        conn
        |> put_status(:forbidden)
        |> json(%{error: "You are viewing this Space as a Ghost. Request access or ask a Curator to add you to converse."})

      true ->
        attrs = Map.merge(params, %{"space_id" => space_id, "author_id" => author_id})
        case Conversations.create_message(attrs) do
          {:ok, message} ->
            message = Conversations.get_message!(message.id)

            # Broadcast on Phoenix PubSub / Channel
            ConcordApiWeb.Endpoint.broadcast("space:#{space_id}", "message_created", %{
              id: message.id,
              space_id: message.space_id,
              author_id: message.author_id,
              author: message.author && %{
                id: message.author.id,
                username: message.author.username,
                display_name: message.author.display_name,
                avatar_url: message.author.avatar_url
              },
              content: message.content,
              reply_to_id: message.reply_to_id,
              type: message.type,
              is_encrypted: message.is_encrypted,
              mls_epoch: message.mls_epoch,
              mls_kind: message.mls_kind,
              inserted_at: message.inserted_at
            })

            conn |> put_status(:created) |> json(message)
          {:error, changeset} ->
            conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
        end
    end
  end

  operation :update,
    summary: "Edit an existing message (author only)",
    parameters: [
      id: [in: :path, description: "Message ID", type: :string, required: true]
    ],
    request_body: {"Updated message content", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{content: %OpenApiSpex.Schema{type: :string}},
      required: [:content]
    }},
    responses: [
      ok: {"Updated message", "application/json", Schemas.Message},
      forbidden: {"Not the author", "application/json", %OpenApiSpex.Schema{type: :object}},
      not_found: {"Message not found", "application/json", %OpenApiSpex.Schema{type: :object}},
      unprocessable_entity: {"Validation errors", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def update(conn, %{"id" => message_id} = params) do
    user_id = conn.assigns[:current_user_id]

    if is_nil(user_id) do
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    else
      case Conversations.edit_message(message_id, user_id, params["content"]) do
        {:ok, message} ->
          ConcordApiWeb.Endpoint.broadcast("space:#{message.space_id}", "message_updated", %{
            id: message.id,
            space_id: message.space_id,
            author_id: message.author_id,
            content: message.content,
            edited_at: message.edited_at,
            inserted_at: message.inserted_at
          })

          json(conn, message)

        {:error, :not_found} ->
          conn |> put_status(:not_found) |> json(%{error: "Message not found"})

        {:error, :forbidden} ->
          conn |> put_status(:forbidden) |> json(%{error: "Only the author can edit this message"})

        {:error, changeset} ->
          conn
          |> put_status(:unprocessable_entity)
          |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    end
  end

  operation :add_reaction,
    summary: "Add emoji reaction to a message",
    parameters: [
      id: [in: :path, description: "Message ID", type: :string, required: true],
      user_id: [in: :header, description: "User ID", type: :string, required: true]
    ],
    request_body: {"Emoji payload", "application/json", %OpenApiSpex.Schema{
      type: :object,
      properties: %{emoji: %OpenApiSpex.Schema{type: :string}},
      required: [:emoji]
    }},
    responses: [
      ok: {"Reaction added", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def add_reaction(conn, %{"id" => message_id, "emoji" => emoji}) do
    user_id = conn.assigns[:current_user_id]

    if user_id do
      case Conversations.add_reaction(message_id, user_id, emoji) do
        {:ok, reaction} ->
          json(conn, reaction)
        {:error, changeset} ->
          conn |> put_status(:unprocessable_entity) |> json(%{errors: Ecto.Changeset.traverse_errors(changeset, fn {msg, _} -> msg end)})
      end
    else
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    end
  end

  operation :remove_reaction,
    summary: "Remove emoji reaction from a message",
    parameters: [
      id: [in: :path, description: "Message ID", type: :string, required: true],
      user_id: [in: :header, description: "User ID", type: :string, required: true],
      emoji: [in: :query, description: "Emoji string", type: :string, required: true]
    ],
    responses: [
      ok: {"Reaction removed", "application/json", %OpenApiSpex.Schema{type: :object}}
    ]

  def remove_reaction(conn, %{"id" => message_id, "emoji" => emoji}) do
    user_id = conn.assigns[:current_user_id]

    if user_id do
      Conversations.remove_reaction(message_id, user_id, emoji)
      json(conn, %{status: "deleted"})
    else
      conn |> put_status(:unauthorized) |> json(%{error: "Authentication required"})
    end
  end
end
