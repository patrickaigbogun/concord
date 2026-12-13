defmodule ConcordApi.Repo.Migrations.AddMlsDeliveryService do
  use Ecto.Migration

  def change do
    create table(:mls_key_packages, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :user_id, references(:users, type: :binary_id, on_delete: :delete_all), null: false
      add :device_id, :string, null: false, default: "primary"
      add :cipher_suite, :string, null: false
      add :key_package_b64, :text, null: false
      add :consumed_at, :utc_datetime_usec

      timestamps(type: :utc_datetime_usec)
    end

    create index(:mls_key_packages, [:user_id, :consumed_at])

    create table(:mls_welcomes, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :space_id, references(:spaces, type: :binary_id, on_delete: :delete_all), null: false
      add :recipient_id, references(:users, type: :binary_id, on_delete: :delete_all), null: false
      add :sender_id, references(:users, type: :binary_id, on_delete: :delete_all), null: false
      add :epoch, :bigint, null: false, default: 0
      add :welcome_b64, :text, null: false
      add :delivered_at, :utc_datetime_usec

      timestamps(type: :utc_datetime_usec)
    end

    create index(:mls_welcomes, [:recipient_id, :delivered_at])
    create index(:mls_welcomes, [:space_id])

    alter table(:messages) do
      add :is_encrypted, :boolean, null: false, default: false
      add :mls_epoch, :bigint
      add :mls_kind, :string
    end
  end
end
