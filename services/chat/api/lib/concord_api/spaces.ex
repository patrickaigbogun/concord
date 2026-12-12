defmodule ConcordApi.Spaces do
  @moduledoc """
  The Spaces context managing Spaces, Space Membership, and Contextual Personas/Tags.
  """

  import Ecto.Query, warn: false
  alias ConcordApi.Repo
  alias ConcordApi.Spaces.{Space, SpaceMember}

  def list_spaces do
    Repo.all(Space)
  end

  def list_user_spaces(user_id) do
    from(s in Space,
      join: sm in SpaceMember,
      on: sm.space_id == s.id,
      where: sm.user_id == ^user_id,
      select: s
    )
    |> Repo.all()
  end

  def list_realm_spaces(realm_id) do
    from(s in Space, where: s.realm_id == ^realm_id)
    |> Repo.all()
  end

  def get_space!(id), do: Repo.get!(Space, id)
  def get_space(id), do: Repo.get(Space, id)

  def create_space(attrs \\ %{}, creator_user_id, creator_tag \\ nil) do
    Repo.transaction(fn ->
      with {:ok, space} <- %Space{} |> Space.changeset(attrs) |> Repo.insert(),
           {:ok, _member} <- %SpaceMember{}
                            |> SpaceMember.changeset(%{
                              space_id: space.id,
                              user_id: creator_user_id,
                              tag: creator_tag,
                              is_curator: true,
                              joined_at: DateTime.utc_now()
                            })
                            |> Repo.insert() do
        space
      else
        {:error, changeset} -> Repo.rollback(changeset)
      end
    end)
  end

  def update_space(%Space{} = space, attrs) do
    space
    |> Space.changeset(attrs)
    |> Repo.update()
  end

  def delete_space(%Space{} = space) do
    Repo.delete(space)
  end

  # Space Members & Contextual Identity
  def list_space_members(space_id) do
    from(sm in SpaceMember,
      where: sm.space_id == ^space_id,
      preload: [:user]
    )
    |> Repo.all()
  end

  def get_space_member(space_id, user_id) do
    Repo.get_by(SpaceMember, space_id: space_id, user_id: user_id)
  end

  def is_space_curator?(space_id, user_id) do
    case get_space_member(space_id, user_id) do
      %SpaceMember{is_curator: true} -> true
      _ -> false
    end
  end

  def is_space_member?(space_id, user_id) do
    user_id != nil and get_space_member(space_id, user_id) != nil
  end

  def can_read_space?(space_id, user_id) do
    if is_nil(user_id) do
      false
    else
      case get_space(space_id) do
        nil ->
          false
        space ->
          cond do
            is_space_member?(space.id, user_id) ->
              true
            space.realm_id != nil and ConcordApi.Realms.is_realm_curator?(space.realm_id, user_id) ->
              true
            space.realm_id != nil and ConcordApi.Realms.is_realm_member?(space.realm_id, user_id) ->
              case ConcordApi.Realms.get_realm(space.realm_id) do
                %{allow_ghosts: true} -> true
                _ -> false
              end
            true ->
              false
          end
      end
    end
  end

  def can_join_space?(space_id, user_id) do
    if is_nil(user_id) do
      false
    else
      case get_space(space_id) do
        nil ->
          false
        space ->
          cond do
            is_space_member?(space.id, user_id) -> true
            space.realm_id == nil and space.visibility == "public" -> true
            space.realm_id != nil and ConcordApi.Realms.is_realm_curator?(space.realm_id, user_id) -> true
            space.realm_id != nil and ConcordApi.Realms.is_realm_member?(space.realm_id, user_id) and space.visibility == "public" -> true
            true -> false
          end
      end
    end
  end

  def list_visible_realm_spaces(realm_id, user_id) do
    realm = ConcordApi.Realms.get_realm(realm_id)
    spaces = list_realm_spaces(realm_id)
    is_realm_curator = user_id != nil and ConcordApi.Realms.is_realm_curator?(realm_id, user_id)
    is_realm_member = user_id != nil and ConcordApi.Realms.is_realm_member?(realm_id, user_id)

    member_space_ids =
      if user_id do
        from(sm in SpaceMember,
          where: sm.user_id == ^user_id,
          select: sm.space_id
        )
        |> Repo.all()
        |> MapSet.new()
      else
        MapSet.new()
      end

    cond do
      is_nil(realm) ->
        []

      is_realm_curator ->
        spaces

      is_realm_member and realm.allow_ghosts ->
        spaces

      is_realm_member ->
        Enum.filter(spaces, fn s -> MapSet.member?(member_space_ids, s.id) end)

      true ->
        Enum.filter(spaces, fn s -> MapSet.member?(member_space_ids, s.id) end)
    end
  end

  def invite_member(space_id, user_id, is_curator \\ false, tag \\ nil) do
    case get_space(space_id) do
      nil ->
        {:error, :not_found}
      space ->
        # Ensure invited member is also admitted to the parent Realm when space belongs to a Realm
        if space.realm_id do
          ConcordApi.Realms.invite_member(space.realm_id, user_id, false)
        end

        case get_space_member(space_id, user_id) do
          nil ->
            %SpaceMember{}
            |> SpaceMember.changeset(%{
              space_id: space_id,
              user_id: user_id,
              tag: tag,
              is_curator: is_curator,
              joined_at: DateTime.utc_now()
            })
            |> Repo.insert()
          member ->
            member
            |> SpaceMember.changeset(%{
              is_curator: is_curator || member.is_curator
            })
            |> Repo.update()
        end
    end
  end

  def update_member(space_id, user_id, attrs) do
    case get_space_member(space_id, user_id) do
      nil -> {:error, :not_found}
      member ->
        member
        |> SpaceMember.changeset(attrs)
        |> Repo.update()
    end
  end

  def remove_member(space_id, user_id) do
    case get_space_member(space_id, user_id) do
      nil -> {:error, :not_found}
      member -> Repo.delete(member)
    end
  end

  def join_space(space_id, user_id, tag \\ nil) do
    %SpaceMember{}
    |> SpaceMember.changeset(%{
      space_id: space_id,
      user_id: user_id,
      tag: tag,
      is_curator: false,
      joined_at: DateTime.utc_now()
    })
    |> Repo.insert()
  end

  def update_contextual_identity(space_id, user_id, attrs) do
    case get_space_member(space_id, user_id) do
      nil -> {:error, :not_found}
      member ->
        member
        |> SpaceMember.changeset(attrs)
        |> Repo.update()
    end
  end

  # Realm Agreement
  def submit_realm_agreement(%Space{} = space, status, agreed_rules) when status in ["agreed", "rejected"] do
    space
    |> Space.changeset(%{
      realm_agreement_status: status,
      realm_agreed_rules: agreed_rules
    })
    |> Repo.update()
  end
end
