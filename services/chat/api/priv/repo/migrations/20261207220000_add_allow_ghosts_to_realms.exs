defmodule ConcordApi.Repo.Migrations.AddAllowGhostsToRealms do
  use Ecto.Migration

  def change do
    alter table(:realms) do
      add :allow_ghosts, :boolean, default: false, null: false
    end
  end
end
