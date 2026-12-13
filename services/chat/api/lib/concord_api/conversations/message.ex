defmodule ConcordApi.Conversations.Message do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id
  @derive {Jason.Encoder, only: [
    :id, :space_id, :author_id, :content, :reply_to_id,
    :type, :is_encrypted, :mls_epoch, :mls_kind, :edited_at, :deleted_at, :inserted_at
  ]}

  schema "messages" do
    belongs_to :space, ConcordApi.Spaces.Space
    belongs_to :author, ConcordApi.Accounts.User
    belongs_to :reply_to, ConcordApi.Conversations.Message
    field :content, :string
    field :type, :string, default: "text" # text | file | media | system
    field :is_encrypted, :boolean, default: false
    field :mls_epoch, :integer
    field :mls_kind, :string # application | commit | nil
    field :edited_at, :utc_datetime_usec
    field :deleted_at, :utc_datetime_usec

    has_many :reactions, ConcordApi.Conversations.Reaction

    timestamps(type: :utc_datetime_usec)
  end

  @doc false
  def changeset(message, attrs) do
    message
    |> cast(attrs, [
      :space_id,
      :author_id,
      :content,
      :reply_to_id,
      :type,
      :is_encrypted,
      :mls_epoch,
      :mls_kind,
      :edited_at,
      :deleted_at
    ])
    |> validate_required([:space_id, :author_id, :content])
    |> validate_inclusion(:type, ["text", "file", "media", "system"])
    |> validate_inclusion(:mls_kind, ["application", "commit"])
    |> validate_number(:mls_epoch, greater_than_or_equal_to: 0)
    |> foreign_key_constraint(:space_id)
    |> foreign_key_constraint(:author_id)
  end
end
