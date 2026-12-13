import Config

# Force using SSL in production. This also sets the "strict-security-transport" header,
# known as HSTS. If you have a health check endpoint, you may want to exclude it below.
# Note `:force_ssl` is required to be set at compile-time.
config :concord_api, ConcordApiWeb.Endpoint,
  force_ssl: [
    rewrite_on: [:x_forwarded_proto],
    exclude: [
      paths: ["/health"],
      hosts: ["localhost", "127.0.0.1"]
    ]
  ]

# Configure Swoosh API Client
config :swoosh, api_client: Swoosh.ApiClient.Req

# Disable Swoosh Local Memory Storage
config :swoosh, local: false

# Disable Phoenix request/channel logging and purge logs below :warning in production
config :phoenix, :logger, false

config :logger,
  level: :warning,
  compile_time_purge_matching: [[level_lower_than: :warning]]

# Runtime production configuration, including reading
# of environment variables, is done on config/runtime.exs.
