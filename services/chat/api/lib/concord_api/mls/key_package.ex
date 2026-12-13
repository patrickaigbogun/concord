defmodule ConcordApi.Mls.KeyPackage do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id
  @derive {Jason.Encoder, only: [
    :id, :user_id, :device_id, :cipher_suite, :key_package_b64, :consumed_at, :inserted_at
  ]}

  schema "mls_key_packages" do
    belongs_to :user, ConcordApi.Accounts.User
    field :device_id, :string, default: "primary"
    field :cipher_suite, :string
    field :key_package_b64, :string
    field :consumed_at, :utc_datetime_usec

    timestamps(type: :utc_datetime_usec)
  end

  @doc false
  def changeset(key_package, attrs) do
    key_package
    |> cast(attrs, [:user_id, :device_id, :cipher_suite, :key_package_b64, :consumed_at])
    |> validate_required([:user_id, :device_id, :cipher_suite, :key_package_b64])
    |> foreign_key_constraint(:user_id)
  end
end
