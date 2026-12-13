defmodule ConcordApiWeb.Plugs.StripIp do
  @moduledoc """
  Zero-knowledge privacy plug that strips client IP addresses and proxy-forwarded
  IP headers from every incoming request so downstream plugs, controllers, and
  error handlers never observe or log client IPs.
  """
  @behaviour Plug
  import Plug.Conn

  @ip_headers [
    "x-forwarded-for",
    "x-real-ip",
    "forwarded",
    "cf-connecting-ip",
    "true-client-ip"
  ]

  @impl true
  def init(opts), do: opts

  @impl true
  def call(conn, _opts) do
    conn = %{conn | remote_ip: {0, 0, 0, 0}}

    Enum.reduce(@ip_headers, conn, fn header, acc ->
      delete_req_header(acc, header)
    end)
  end
end
