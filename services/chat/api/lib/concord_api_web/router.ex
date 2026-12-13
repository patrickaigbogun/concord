defmodule ConcordApiWeb.Router do
  use ConcordApiWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
    plug ConcordApiWeb.Plugs.ConcordAuth
    plug OpenApiSpex.Plug.PutApiSpec, module: ConcordApiWeb.ApiSpec
  end

  scope "/" do
    get "/health", ConcordApiWeb.HealthController, :index
  end

  scope "/api" do
    pipe_through :api

    get "/openapi.json", OpenApiSpex.Plug.RenderSpec, []
    get "/swagger", OpenApiSpex.Plug.SwaggerUI, path: "/api/openapi.json"
  end

  scope "/api/v1", ConcordApiWeb do
    pipe_through :api

    # Users
    resources "/users", UserController, only: [:create, :show]
    get "/users/by-username/:username", UserController, :by_username

    # Invites
    get "/invites", RealmController, :my_invites
    post "/invites/:id/accept", RealmController, :accept_invite
    post "/invites/:id/decline", RealmController, :decline_invite

    # Realms
    resources "/realms", RealmController, only: [:index, :create, :show, :update]
    post "/realms/:id/join", RealmController, :join
    post "/realms/:id/admit", RealmController, :admit
    get "/realms/:id/members", RealmController, :members
    post "/realms/:id/invite", RealmController, :invite
    patch "/realms/:id/members/:user_id", RealmController, :update_member
    delete "/realms/:id/members/:user_id", RealmController, :remove_member
    post "/realms/:id/spaces", RealmController, :add_space
    post "/realms/:id/spaces/:space_id/agree-rules", RealmController, :agree_rules

    # Spaces
    resources "/spaces", SpaceController, only: [:index, :create, :show]
    post "/spaces/:id/join", SpaceController, :join
    get "/spaces/:id/members", SpaceController, :members
    post "/spaces/:id/invite", SpaceController, :invite
    patch "/spaces/:id/members/:user_id", SpaceController, :update_member
    delete "/spaces/:id/members/:user_id", SpaceController, :remove_member
    put "/spaces/:id/identity", SpaceController, :update_identity

    # Messages (Continuous Chat)
    get "/spaces/:space_id/messages", MessageController, :index
    post "/spaces/:space_id/messages", MessageController, :create
    patch "/messages/:id", MessageController, :update
    post "/messages/:id/reactions", MessageController, :add_reaction
    delete "/messages/:id/reactions", MessageController, :remove_reaction

    # Posts, Comments & Echos
    get "/spaces/:space_id/posts", PostController, :index
    post "/spaces/:space_id/posts", PostController, :create
    get "/posts/:id", PostController, :show
    post "/posts/:id/echo", PostController, :echo
    get "/posts/:post_id/comments", PostController, :index_comments
    post "/posts/:post_id/comments", PostController, :create_comment

    # Files & Media views
    get "/spaces/:space_id/files", FileController, :index_files
    get "/spaces/:space_id/media", FileController, :index_media
    post "/spaces/:space_id/files", FileController, :create

    # MLS Delivery Service (E2EE)
    post "/mls/key-packages", MlsController, :upload_key_packages
    get "/mls/key-packages/count", MlsController, :key_package_count
    post "/mls/key-packages/claim", MlsController, :claim_key_package
    post "/spaces/:space_id/mls/commits", MlsController, :publish_commit
    get "/mls/welcomes", MlsController, :list_welcomes
    post "/mls/welcomes/:id/ack", MlsController, :ack_welcome
  end

  # Enable LiveDashboard and Swoosh mailbox preview in development
  if Application.compile_env(:concord_api, :dev_routes) do
    import Phoenix.LiveDashboard.Router

    scope "/dev" do
      pipe_through [:fetch_session, :protect_from_forgery]

      live_dashboard "/dashboard", metrics: ConcordApiWeb.Telemetry
      forward "/mailbox", Plug.Swoosh.MailboxPreview
    end
  end
end
