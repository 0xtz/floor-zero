import { redirect } from '@tanstack/react-router'
import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { get_auth } from './auth'
import { read_server_env } from './env'

async function has_authenticated_session(headers: Headers): Promise<boolean> {
  if (!read_server_env()) {
    return false
  }

  try {
    const session = await get_auth().api.getSession({ headers })
    return Boolean(session?.user)
  } catch (error) {
    console.error('auth-middleware:getSession', error)
    return false
  }
}

// redirects direct HTTP/SSR requests to guest-only routes like /login
export const guest_only_middleware = createMiddleware().server(async ({ request, next }) => {
  if (await has_authenticated_session(request.headers)) {
    throw redirect({ to: '/' })
  }

  return next()
})

// redirects direct HTTP/SSR requests to auth-only routes like /settings
export const auth_only_middleware = createMiddleware().server(async ({ request, next }) => {
  if (!(await has_authenticated_session(request.headers))) {
    throw redirect({ to: '/login' })
  }

  return next()
})

// used by route beforeLoad so client-side SPA navigations also enforce auth guards
export const fetch_is_authenticated = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = getRequestHeaders()
  return has_authenticated_session(headers)
})
