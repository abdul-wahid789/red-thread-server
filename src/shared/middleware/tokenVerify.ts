import { jwtVerify, createRemoteJWKSet } from 'jose'

const CLIENT_URL=process.env.CLIENT_URL

export async function validateToken(token: string) {
  try {
    const JWKS = createRemoteJWKSet(
      new URL(`${CLIENT_URL}/api/auth/jwks`)
    )
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: CLIENT_URL, // Should match your JWT issuer, which is the BASE_URL
      audience: CLIENT_URL, // Should match your JWT audience, which is the BASE_URL by default
    })
    return payload
  } catch (error) {
    console.error('Token validation failed:', error)
    throw error
  }
}

// // Usage example
// const token = 'your.jwt.token' // this is the token you get from the /api/auth/token endpoint
// const payload = await validateToken(token)