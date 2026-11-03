import { fetchHealth } from './api'

const button = document.querySelector<HTMLButtonElement>('#check')!
const result = document.querySelector<HTMLElement>('#result')!
button.addEventListener('click', async () => {
  button.disabled = true
  result.textContent = 'Checking…'
  try {
    result.textContent = JSON.stringify(await fetchHealth(), null, 2)
  } catch {
    result.textContent = 'Connection failed. Check the backend server, API URL and CORS origins.'
  } finally {
    button.disabled = false
  }
})
