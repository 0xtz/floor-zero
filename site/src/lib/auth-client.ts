import { createAuthClient } from 'better-auth/react'

export const auth_client = createAuthClient()

export const sign_out = async () => { await auth_client.signOut() }
