import { createApp } from 'vue'
import './admin.css'
import AdminApp from './AdminApp.vue'

const root = document.getElementById('nextinject-admin')

if (root) {
	const initialPayload = (() => {
		try {
			const bytes = Uint8Array.from(window.atob(root.dataset.initial || ''), (character) => character.charCodeAt(0))
			return JSON.parse(new TextDecoder().decode(bytes))
		} catch (error) {
			console.error('NextInject: failed to parse initial payload', error)
			return {}
		}
	})()

	createApp(AdminApp, { initialPayload }).mount(root)
}
