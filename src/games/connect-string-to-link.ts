import { resolve4 } from 'node:dns/promises'
import { isIP } from 'node:net'

interface SteamConnect {
  server: string
  port?: number
  password?: string
}

const parseConnectString = (connect: string): SteamConnect | undefined => {
  const match =
    /^connect\s+([^:;]+)(?::(\d+))?(?:;\s*password\s+(.+))?$/.exec(connect.trim())
  if (!match?.[1]) return undefined

  return {
    server: match[1],
    ...(match[2] ? { port: Number.parseInt(match[2], 10) } : {}),
    ...(match[3] ? { password: match[3] } : {}),
  }
}

export const connectStringToLink = async (connectString: string): Promise<string | undefined> => {
  const connect = parseConnectString(connectString)
  if (!connect) return undefined

  // Steam's steam://connect handler stopped resolving DNS hostnames. Resolve the
  // public hostname for the protocol URL while keeping the hostname in the visible
  // connect command copied by the player.
  let server = connect.server
  if (!isIP(server)) {
    try {
      server = (await resolve4(server))[0] ?? server
    } catch {
      // Preserve the hostname as a fallback if DNS is temporarily unavailable.
    }
  }

  let address = server
  if (connect.port) address += `:${connect.port}`
  if (connect.password) address += `/${connect.password}`

  return `steam://connect/${address}`
}
