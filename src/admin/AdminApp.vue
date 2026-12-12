<template>
	<div class="nextinject-admin-page">
		<NcSettingsSection
			name="NextInject"
			description="Systemweite Dateimarker und Public-Share-Aktionen. Änderungen werden erst mit Speichern aktiv.">
			<div class="nextinject-toolbar">
				<NcButton
					variant="primary"
					:disabled="saving || !isDirty || validationErrors.length > 0"
					@click="saveState">
					<template #icon>
						<NcIconSvgWrapper :path="mdiContentSave" />
					</template>
					{{ saving ? 'Speichert ...' : 'Speichern' }}
				</NcButton>
				<NcButton @click="addRule">
					<template #icon>
						<NcIconSvgWrapper :path="mdiPlus" />
					</template>
					Regel hinzufügen
				</NcButton>
				<input
					ref="importInput"
					class="hidden-visually"
					type="file"
					accept="application/json"
					@change="importConfiguration">
			</div>

			<NcNoteCard
				v-if="message"
				class="nextinject-note"
				:type="message.type"
				:show-alert="message.type === 'error'">
				{{ message.text }}
			</NcNoteCard>

			<NcNoteCard
				v-if="validationErrors.length > 0"
				class="nextinject-note"
				type="warning"
				show-alert>
				<div class="nextinject-validation">
					<strong>Speichern ist erst nach Korrektur möglich.</strong>
					<ul>
						<li
							v-for="error in validationErrors"
							:key="error">
							{{ error }}
						</li>
					</ul>
				</div>
			</NcNoteCard>

			<p class="nextinject-overview" aria-live="polite">
				{{ liveStats.active }} von {{ liveStats.total }} Regeln aktiv
				<span aria-hidden="true">·</span> Letzte Änderung {{ formattedLastModified }}
				<strong v-if="isDirty">Ungespeicherte Änderungen</strong>
			</p>
		</NcSettingsSection>

		<NcSettingsSection
			name="Regeln"
			description="Pro Datei erscheint ein Badge. Treffen mehrere Regeln zu, entscheidet die höhere Priorität.">
			<NcEmptyContent v-if="state.rules.length === 0" name="Keine Regeln"
				description="Lege eine Regel an oder nutze eine Badge-Vorlage." />
			<section v-for="group in ruleGroups" :key="group.type" class="nextinject-rule-group">
				<h3>{{ group.label }} <span>{{ group.rules.length }}</span></h3>
				<p>{{ group.description }}</p>
				<div class="nextinject-rule-list">
					<details v-for="rule in group.rules" :id="'nextinject-rule-' + rule.id" :key="rule.id"
						class="nextinject-rule-card">
						<summary class="nextinject-rule-card__header">
							<span class="nextinject-rule-card__name">{{ rule.label || 'Neue Regel' }}</span>
							<span :class="['nextinject-badge', getPreset(rule.badgePreset).className]">
								<span class="nextinject-badge__icon" aria-hidden="true">{{ getPreset(rule.badgePreset).icon }}</span>
								{{ getPreset(rule.badgePreset).text }}
							</span>
							<span class="nextinject-rule-card__match">{{ rule.matcher.value || 'Suchwert fehlt' }}</span>
							<span class="nextinject-rule-card__status" :data-active="rule.enabled">{{ rule.enabled ? 'Aktiv' : 'Inaktiv' }}</span>
							<span class="nextinject-rule-card__priority">Prio {{ rule.priority }}</span>
						</summary>
						<div class="nextinject-rule-card__body">
							<div class="nextinject-form-grid">
								<label>Regelname<input v-model="rule.label" type="text" maxlength="100"></label>
								<label>Auslöser
									<select :value="rule.matcher.type" @change="setMatcherType(rule, $event.target.value)">
										<option value="tag">Schlagwort</option>
										<option value="substring">Dateiname enthält</option>
									</select>
								</label>
								<label>{{ rule.matcher.type === 'tag' ? 'Schlagwortname' : 'Text im Dateinamen' }}
									<input v-model="rule.matcher.value" type="text"
										:placeholder="rule.matcher.type === 'tag' ? 'Angebot' : '_AN'">
								</label>
								<label>Badge-Vorlage
									<select :value="rule.badgePreset" @change="setPreset(rule, getPreset($event.target.value))">
										<option v-for="preset in presetList" :key="preset.key" :value="preset.key">{{ preset.label }}</option>
									</select>
								</label>
								<label>Priorität<input v-model.number="rule.priority" type="number" min="0" max="999"></label>
								<label class="nextinject-form-grid__wide">Beschreibung
									<input v-model="rule.description" type="text" maxlength="180">
								</label>
							</div>
							<div class="nextinject-inline-options">
								<NcCheckboxRadioSwitch v-model="rule.enabled" type="switch">Aktiv</NcCheckboxRadioSwitch>
								<NcCheckboxRadioSwitch v-model="rule.matcher.caseSensitive">Groß- und Kleinschreibung beachten</NcCheckboxRadioSwitch>
								<NcCheckboxRadioSwitch :model-value="rule.surfaces.includes('files')"
									@update:model-value="toggleSurface(rule, 'files', $event)">Interne Dateiliste</NcCheckboxRadioSwitch>
								<NcCheckboxRadioSwitch :model-value="rule.surfaces.includes('public')"
									@update:model-value="toggleSurface(rule, 'public', $event)">Öffentliche Freigabe</NcCheckboxRadioSwitch>
							</div>
							<div v-if="rule.matcher.type !== 'tag'" class="nextinject-header-action">
								<NcCheckboxRadioSwitch :model-value="Boolean(rule.headerAction)" type="switch"
									@update:model-value="toggleHeaderAction(rule, $event)">Aktion in der öffentlichen Freigabe</NcCheckboxRadioSwitch>
								<div v-if="rule.headerAction" class="nextinject-form-grid">
									<label>Button-Text<input v-model="rule.headerAction.label" type="text"></label>
									<label>URL<input v-model="rule.headerAction.url" type="text" inputmode="url"
										placeholder="https://example.com/confirm?file={fileName}"></label>
									<label>Darstellung
										<select v-model="rule.headerAction.variant">
											<option v-for="variant in variantOptions" :key="variant.key" :value="variant.key">{{ variant.label }}</option>
										</select>
									</label>
								</div>
							</div>
							<div class="nextinject-rule-card__actions">
								<NcButton variant="tertiary" @click="removeRule(rule.id)">
									<template #icon><NcIconSvgWrapper :path="mdiTrashCanOutline" /></template>
									Regel löschen
								</NcButton>
							</div>
						</div>
					</details>
				</div>
			</section>
		</NcSettingsSection>

		<NcSettingsSection name="Vorlagen und Werkzeuge">
			<details class="nextinject-tools">
				<summary>Badge-Vorlagen</summary>
				<div class="nextinject-preset-list">
					<button v-for="preset in presetList" :key="preset.key" class="nextinject-preset"
						type="button" @click="addPresetRule(preset.key)">
						<span :class="['nextinject-badge', preset.className]">
							<span class="nextinject-badge__icon" aria-hidden="true">{{ preset.icon }}</span>
							{{ preset.label }}
						</span>
						<span>{{ preset.description }}</span>
					</button>
				</div>
			</details>
			<details class="nextinject-tools">
				<summary>Konfiguration und Laufzeit</summary>
				<div class="nextinject-toolbar">
				<NcButton :disabled="busy" @click="resetDefaults">
					<template #icon>
						<NcIconSvgWrapper :path="mdiRestore" />
					</template>
					Standardregeln laden
				</NcButton>
				<NcButton :disabled="busy" @click="exportConfiguration">
					<template #icon>
						<NcIconSvgWrapper :path="mdiDownload" />
					</template>
					Export
				</NcButton>
				<NcButton :disabled="busy" @click="triggerImport">
					<template #icon>
						<NcIconSvgWrapper :path="mdiUpload" />
					</template>
					Import
				</NcButton>
				</div>
				<div class="nextinject-form-grid">
					<label>Verzögerung für die Anzeige (ms)
						<input v-model.number="state.settings.injectionDelay" type="number" min="0" max="5000">
					</label>
					<NcCheckboxRadioSwitch v-model="state.settings.debugMode" type="switch">Debug-Ausgabe aktivieren</NcCheckboxRadioSwitch>
				</div>
			</details>
		</NcSettingsSection>

		<NcDialog
			v-model:open="confirmDialog.open"
			:name="confirmDialog.name"
			:message="confirmDialog.text"
			:buttons="confirmButtons"
			@closing="handleConfirmClosing" />
	</div>
</template>

<script setup>
import { computed, nextTick, reactive, ref } from 'vue'
import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import {
	mdiContentSave,
	mdiDownload,
	mdiPlus,
	mdiRestore,
	mdiTrashCanOutline,
	mdiUpload,
} from '@mdi/js'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcSettingsSection from '@nextcloud/vue/components/NcSettingsSection'

const props = defineProps({
	initialPayload: {
		type: Object,
		default: () => ({}),
	},
})

const matcherDefaults = {
	angebot: '_AN',
	rechnung: '_RE',
	lieferung: '_LI',
	bestellung: '_BE',
	protokoll: '_PROT',
	hinweis: '_TAG',
}

const variantOptions = [
	{ key: 'primary', label: 'Primär' },
	{ key: 'secondary', label: 'Sekundär' },
	{ key: 'warning', label: 'Warnung' },
]

const api = {
	adminConfig: generateUrl('/apps/nextinject/api/v1/admin/config'),
	adminReset: generateUrl('/apps/nextinject/api/v1/admin/config/reset'),
	adminImport: generateUrl('/apps/nextinject/api/v1/admin/config/import'),
	adminExport: generateUrl('/apps/nextinject/api/v1/admin/config/export'),
}

const importInput = ref(null)
const saving = ref(false)
const busy = ref(false)
const message = ref(null)
const confirmDialog = reactive({
	open: false,
	name: '',
	text: '',
	confirmLabel: 'Bestätigen',
	rejectLabel: 'Abbrechen',
	variant: 'warning',
	answer: false,
	resolve: null,
})

const clone = (value) => JSON.parse(JSON.stringify(value ?? null))

const initialRules = Array.isArray(props.initialPayload.rules) ? clone(props.initialPayload.rules) : []
const initialSettings = props.initialPayload.settings || { injectionDelay: 180, debugMode: false }

const state = reactive({
	rules: initialRules,
	settings: {
		injectionDelay: Number(initialSettings.injectionDelay ?? 180),
		debugMode: Boolean(initialSettings.debugMode ?? false),
	},
	presets: props.initialPayload.presets || {},
	stats: props.initialPayload.stats || { total: initialRules.length, active: 0, lastModified: 'Never' },
	meta: props.initialPayload.meta || {},
})

const persistedSnapshot = ref(snapshotState())

const presetList = computed(() => Object.values(state.presets))

const liveStats = computed(() => ({
	total: state.rules.length,
	active: state.rules.filter((rule) => rule.enabled).length,
	lastModified: state.stats.lastModified || 'Never',
}))

const formattedLastModified = computed(() => {
	if (!liveStats.value.lastModified || liveStats.value.lastModified === 'Never') {
		return 'Nie'
	}

	const date = new Date(liveStats.value.lastModified)
	if (Number.isNaN(date.getTime())) {
		return liveStats.value.lastModified
	}

	return new Intl.DateTimeFormat(undefined, {
		dateStyle: 'medium',
		timeStyle: 'short',
	}).format(date)
})

const ruleGroups = computed(() => [
	{ type: 'tag', label: 'Schlagwort-Regeln', description: 'Verwende „Schlagworte verwalten“ an einer Datei, um das passende Badge zu setzen.' },
	{ type: 'substring', label: 'Dateinamen-Regeln', description: 'Erkennen Namensmuster wie _AN, auch bei älteren Ablagen.' },
].map((group) => ({
	...group,
	rules: state.rules.filter((rule) => rule.matcher.type === group.type).sort((a, b) => b.priority - a.priority),
})).filter((group) => group.rules.length > 0))

const validationErrors = computed(() => {
	const errors = []
	state.rules.forEach((rule, index) => {
		const label = rule.label || `Regel ${index + 1}`
		if (!String(rule.matcher?.value || '').trim()) {
			errors.push(`${label}: Suchwert fehlt.`)
		}
		if (!Array.isArray(rule.surfaces) || rule.surfaces.length === 0) {
			errors.push(`${label}: mindestens einen Anzeigebereich wählen.`)
		}
		if (rule.headerAction) {
			if (!String(rule.headerAction.label || '').trim()) {
				errors.push(`${label}: Button-Text fehlt.`)
			}
			if (!isAllowedActionUrl(rule.headerAction.url)) {
				errors.push(`${label}: URL der Aktion ist ungültig.`)
			}
		}
	})
	return errors
})

const isDirty = computed(() => snapshotState() !== persistedSnapshot.value)

const confirmButtons = computed(() => [
	{
		label: confirmDialog.rejectLabel,
		callback: () => {
			confirmDialog.answer = false
			return true
		},
	},
	{
		label: confirmDialog.confirmLabel,
		variant: confirmDialog.variant,
		callback: () => {
			confirmDialog.answer = true
			return true
		},
	},
])

function snapshotState() {
	return JSON.stringify({
		rules: state?.rules ?? initialRules,
		settings: state?.settings ?? initialSettings,
	})
}

function getPreset(key) {
	return state.presets[key] || state.presets.hinweis || {
		key: 'hinweis',
		label: 'Hinweis',
		description: 'Generischer Marker',
		className: 'nextinject-badge--hinweis',
		text: 'Hinweis',
		icon: 'HI',
		defaultPriority: 120,
	}
}

function setPreset(rule, preset) {
	const nextPreset = preset?.key ? getPreset(preset.key) : getPreset('hinweis')
	rule.badgePreset = nextPreset.key
	if (!rule.label) {
		rule.label = nextPreset.label
	}
	if (!rule.description) {
		rule.description = nextPreset.description
	}
}

function setMatcherType(rule, type) {
	rule.matcher.type = type
	if (type === 'tag') rule.headerAction = null
	nextTick(() => focusRule(rule))
}

function focusRule(rule) {
	const card = document.getElementById('nextinject-rule-' + rule.id)
	if (!card) return
	card.open = true
	card.querySelector('summary')?.focus()
}

function insertRule(rule) {
	state.rules.unshift(rule)
	nextTick(() => focusRule(rule))
}

function createRuleFromPreset(presetKey) {
	const preset = getPreset(presetKey)
	return {
		id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
		enabled: true,
		label: preset.label,
		matcher: {
			type: 'substring',
			value: matcherDefaults[presetKey] || '_TAG',
			caseSensitive: true,
		},
		surfaces: ['files', 'public'],
		badgePreset: preset.key,
		headerAction: null,
		description: preset.description || '',
		priority: preset.defaultPriority || 100,
	}
}

function addRule() {
	insertRule({
		id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
		enabled: true,
		label: 'Neue Regel',
		matcher: { type: 'substring', value: '', caseSensitive: true },
		surfaces: ['files'],
		badgePreset: 'hinweis',
		headerAction: null,
		description: '',
		priority: 100,
	})
}

function addPresetRule(presetKey) {
	insertRule(createRuleFromPreset(presetKey))
}

async function removeRule(id) {
	const rule = state.rules.find((item) => item.id === id)
	const confirmed = await askConfirmation({
		name: 'Regel löschen',
		text: `Die Regel "${rule?.label || 'ohne Label'}" wird aus der aktuellen Konfiguration entfernt.`,
		confirmLabel: 'Löschen',
		variant: 'error',
	})
	if (!confirmed) {
		return
	}
	state.rules = state.rules.filter((item) => item.id !== id)
	setMessage('Regel entfernt. Speichern übernimmt die Änderung.', 'info')
}

function toggleSurface(rule, surface, enabled) {
	const surfaces = new Set(rule.surfaces || [])
	if (enabled) {
		surfaces.add(surface)
	} else {
		surfaces.delete(surface)
	}
	rule.surfaces = Array.from(surfaces)
}

function toggleHeaderAction(rule, enabled) {
	rule.headerAction = enabled
		? (rule.headerAction || { enabled: true, label: '', url: '', variant: 'secondary' })
		: null
}

async function saveState() {
	if (validationErrors.value.length > 0) {
		setMessage('Bitte korrigiere die markierten Regeln vor dem Speichern.', 'warning')
		return
	}

	saving.value = true
	try {
		const response = await axios.post(api.adminConfig, {
			rules: state.rules,
			settings: state.settings,
		})
		applyState(response.data.state)
		persistedSnapshot.value = snapshotState()
		setMessage('Konfiguration gespeichert.', 'success')
	} catch (error) {
		handleError(error, 'Speichern fehlgeschlagen.')
	} finally {
		saving.value = false
	}
}

async function resetDefaults() {
	const confirmed = await askConfirmation({
		name: 'Standardregeln laden',
		text: 'Die gespeicherte NextInject-Konfiguration wird durch die Standardregeln ersetzt.',
		confirmLabel: 'Standardregeln laden',
		variant: 'warning',
	})
	if (!confirmed) {
		return
	}

	await runServerAction(async () => {
		const response = await axios.post(api.adminReset)
		applyState(response.data.state)
		persistedSnapshot.value = snapshotState()
		setMessage('Standardregeln geladen.', 'success')
	}, 'Standardregeln konnten nicht geladen werden.')
}

function triggerImport() {
	importInput.value?.click()
}

async function importConfiguration(event) {
	const file = event.target.files?.[0]
	event.target.value = ''
	if (!file) {
		return
	}

	let parsed
	try {
		parsed = JSON.parse(await file.text())
	} catch (error) {
		handleError(error, 'Import-Datei ist kein gültiges JSON.')
		return
	}

	await runServerAction(async () => {
		const response = await axios.post(api.adminImport, parsed)
		applyState(response.data.state)
		persistedSnapshot.value = snapshotState()
		setMessage('Import erfolgreich übernommen.', 'success')
	}, 'Import fehlgeschlagen.')
}

async function exportConfiguration() {
	await runServerAction(async () => {
		const response = await axios.get(api.adminExport)
		const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' })
		const link = document.createElement('a')
		link.href = URL.createObjectURL(blob)
		link.download = 'nextinject-config.json'
		link.click()
		URL.revokeObjectURL(link.href)
	}, 'Export fehlgeschlagen.')
}

async function runServerAction(action, fallbackMessage) {
	busy.value = true
	try {
		await action()
	} catch (error) {
		handleError(error, fallbackMessage)
	} finally {
		busy.value = false
	}
}

function applyState(nextState) {
	if (!nextState) {
		throw new Error('Serverantwort enthält keinen Konfigurationsstand.')
	}
	state.rules = Array.isArray(nextState.rules) ? clone(nextState.rules) : []
	state.settings = nextState.settings || { injectionDelay: 180, debugMode: false }
	state.presets = nextState.presets || state.presets
	state.stats = nextState.stats || state.stats
	state.meta = nextState.meta || state.meta
}

function setMessage(text, type = 'success') {
	message.value = { text, type }
}

function handleError(error, fallbackMessage) {
	const text = error?.response?.data?.error || error?.message || fallbackMessage
	setMessage(text, 'error')
}

function askConfirmation({ name, text, confirmLabel, rejectLabel = 'Abbrechen', variant = 'warning' }) {
	return new Promise((resolve) => {
		Object.assign(confirmDialog, {
			open: true,
			name,
			text,
			confirmLabel,
			rejectLabel,
			variant,
			answer: false,
			resolve,
		})
	})
}

function handleConfirmClosing() {
	if (!confirmDialog.resolve) {
		return
	}

	const resolve = confirmDialog.resolve
	const answer = confirmDialog.answer === true
	confirmDialog.resolve = null
	confirmDialog.answer = false
	resolve(answer)
}

function isAllowedActionUrl(url) {
	if (!String(url || '').trim()) {
		return false
	}

	try {
		const probe = String(url).replaceAll('{contextLabel}', 'context').replaceAll('{fileName}', 'file')
		const parsed = new URL(probe)
		return ['http:', 'https:'].includes(parsed.protocol)
	} catch (error) {
		return false
	}
}
</script>
