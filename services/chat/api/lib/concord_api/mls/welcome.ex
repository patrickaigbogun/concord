defmodule ConcordApi.Mls.Welcome do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id
  @derive {Jason.Encoder, only: [
    :id, :space_id, :recipient_id, :sender_id, :epoch, :welcome_b64, :delivered_at, :inserted_at
  ]}

  schema "mls_welcomes" do
    belongs_to :space, ConcordApi.Spaces.Space
    belongs_to :recipient, ConcordApi.Accounts.User
    belongs_to :sender, ConcordApi.Accounts.User
    field :epoch, :integer, default: 0
    field :welcome_b64, :string
    field :delivered_at, :utc_datetime_usec

    timestamps(type: :utc_datetime_usec)
  end

  @doc false
  def changeset(welcome, attrs) do
    welcome
    |> cast(attrs, [:space_id, :recipient_id, :sender_id, :epoch, :welcome_b64, :delivered_at])
    |> validate_required([:space_id, :recipient_id, :sender_id, :epoch, :welcome_b64])
    |> validate_number(:epoch, greater_than_or_equal_to: 0)
    |> foreign_key_constraint(:space_id)
    |> foreign_key_constraint(:recipient_id)
    |> foreign_key_constraint(:sender_id)
  end
end
