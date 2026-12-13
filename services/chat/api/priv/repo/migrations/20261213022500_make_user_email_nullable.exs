defmodule ConcordApi.Repo.Migrations.MakeUserEmailNullable do
  use Ecto.Migration

  def up do
    alter table(:users) do
      modify :email, :string, null: true
    end

    execute "UPDATE users SET email = NULL"
  end

  def down do
    execute "UPDATE users SET email = username || '@id.dexx.systems' WHERE email IS NULL"

    alter table(:users) do
      modify :email, :string, null: false
    end
  end
end
