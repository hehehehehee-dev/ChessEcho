import { model } from './model.js'
self.onmessage = ({ data }) => {
  try {
    self.postMessage(model(data))
  } catch (e) {
    self.postMessage({ error: e.message })
  }
}
