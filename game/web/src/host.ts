// where the page starts the game
import { fail, start } from './host/start.ts'

if (typeof document !== 'undefined' && document.getElementById('surface')) {
  start().catch(fail)
}
