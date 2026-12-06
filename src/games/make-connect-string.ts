interface MakeConnectStringProps {
  address: string
  port: string | number
  password: string | undefined
}

// eslint-disable-next-line @typescript-eslint/require-await
export async function makeConnectString(props: MakeConnectStringProps) {
  // The configured address is the public player-facing address. Preserve hostnames
  // so dynamic DNS records continue to work after the server's public IP changes.
  let connectString = `connect ${props.address}:${props.port}`
  if (props.password) {
    connectString += `; password ${props.password}`
  }

  return connectString
}
