interface SteamConnect {
  server: string
  port?: number
  password?: string
}

const parseConnectString = (connect: string): SteamConnect | undefined => {
  const match = /^connect\s+([^:;]+)(?::(\d+))?(?:;\s*password\s+(.+))?$/.exec(connect.trim())
  if (!match?.[1]) return undefined

  return {
    server: match[1],
    ...(match[2] ? { port: Number.parseInt(match[2], 10) } : {}),
    ...(match[3] ? { password: match[3] } : {}),
  }
}

// eslint-disable-next-line @typescript-eslint/require-await
export const connectStringToLink = async (connectString: string): Promise<string | undefined> => {
  const connect = parseConnectString(connectString)
  if (!connect) return undefined

  // Keep the configured public hostname in the Steam URL too. Resolving here
  // would pin a dynamic address and make the link stale after an IP change.
  let address = connect.server
  if (connect.port) address += \`:\${connect.port}\`
  if (connect.password) address += \`/\${connect.password}\`

  return \`steam://connect/\${address}\`
}
