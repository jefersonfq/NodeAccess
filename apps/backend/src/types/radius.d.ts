declare module 'radius' {
  const radius: {
    encode(options: {
      code: 'Access-Request'
      identifier: number
      authenticator: Buffer
      secret: string
      add_message_authenticator: true
      attributes: Array<[string, string]>
    }): Buffer
  }
  export default radius
}
