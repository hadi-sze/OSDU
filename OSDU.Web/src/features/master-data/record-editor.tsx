'use client'
import FormLoading from '@/components/loading-ui/form-loading'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState } from 'react'
import { useDispatch } from 'react-redux'
import { assetsApi } from '@/lib/store'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from '@mui/material'
import { Stack as JoyStack, Button as JoyButton, Alert as JoyAlert, Autocomplete, Box, Checkbox, FormControl, FormHelperText, FormLabel, Input, Textarea } from '@mui/joy'
import { CssVarsProvider } from '@mui/joy/styles'
import { Eye, Pencil, Trash2 } from 'lucide-react'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerHeader, DrawerFooter } from '@/components/ui/drawer'
import { OrbitRing } from '@/components/loading-ui/orbit-ring'
import { joyTheme } from '@/theme/theme'
import Sheet from '@mui/joy/Sheet'
import JoyDialogTitle from '@mui/joy/DialogTitle'
import ModalClose from '@mui/joy/ModalClose'
import JoyModal from '@mui/joy/Modal'
import JoyModalDialog from '@mui/joy/ModalDialog'
import JoyDialogActions from '@mui/joy/DialogActions'
import WellRecordDrawer from '@/features/wells/well-record-drawer'

export const recordApi = assetsApi.enhanceEndpoints({ addTagTypes: ['EditableRecord', 'RecordReferences'] }).injectEndpoints({
    overrideExisting: process.env.NODE_ENV === 'development',
    endpoints: builder => ({
        wellReference: builder.query<Option[], string>({
            query: key => 'wells/references/' + key,
            providesTags: ['RecordReferences', 'Field', 'Crs', 'WellStatus'],
            keepUnusedDataFor: 300,
        }),
        recordDetail: builder.query<Detail, string>({
            query: path => path,
            providesTags: (_data, _error, path) => [
                { type: 'EditableRecord', id: path }, 'RecordReferences', 'Field', 'Crs', 'WellStatus',
            ],
            keepUnusedDataFor: 300,
        }),
        recordList: builder.query<RecordList, 'wellbores' | 'formations'>({
            query: table => 'well-records/' + table,
            providesTags: ['Wellbore', 'Well', 'Field', 'Crs', 'RecordReferences'],
        }),
        changeRecord: builder.mutation<unknown, { path: string; removing: boolean; creating?: boolean; changes: Record<string, unknown> }>({
            query: ({ path, removing, creating, changes }) => ({
                url: path, method: removing ? 'DELETE' : creating ? 'POST' : 'PATCH', body: removing ? undefined : changes,
            }),
            invalidatesTags: (_data, error, { path }) => error ? [] : [
                { type: 'EditableRecord', id: path }, 'RecordReferences',
                ...(path === 'well-records/wellbores' || path.startsWith('well-records/wellbores/') ? ['Wellbore' as const] : []),
            ],
        }),
    }),
})

export function RowActions({ name, onDelete, onView, onEdit }: {
    name: string; onDelete?: () => void; onView?: () => void; onEdit?: () => void
}) {
    const actions = [
        { label: 'Delete', icon: Trash2, run: onDelete },
        { label: 'View', icon: Eye, run: onView },
        { label: 'Edit', icon: Pencil, run: onEdit },
    ]
    return <>{actions.map(({ label, icon: Icon, run }) => run && <IconButton key={label}
        color="primary" size="small" aria-label={label + ' ' + name} title={label} onClick={run}>
        <Icon size={17} strokeWidth={1.6} />
    </IconButton>)}</>
}

type Option = { id: number; label: string; copyValue: string | null }
type Field = { key: string; label: string; kind: string; required: boolean; maxLength: number | null; copyTo: string | null }
type RelatedRecord = { id: number; name: string }
type Detail = { related?: { wellbores: RelatedRecord[]; completions: RelatedRecord[] }; record: Record<string, unknown>; fields: Field[]; lookups: Record<string, Option[]> }
type RecordList = Pick<Detail, 'fields' | 'lookups'> & { rows: Record<string, unknown>[] }
const wellboreDefaults = { isActive: true }
const fieldTemplate: Field[] = [
    { key: 'fieldName', label: 'Field name', kind: 'text', required: true, maxLength: 100, copyTo: null },
    ...([
        ['fieldAbbreviation', 'Abbreviation', 20], ['fieldTypeName', 'Field type name', 50],
        ['crsName', 'CRS name', 50], ['sourceName', 'Source name', 40], ['uidref', 'External UID reference', 64], ['remark', 'Remarks', 2000],
    ] as const).map(([key, label, maxLength]) => ({ key, label, kind: 'text', required: false, maxLength, copyTo: null })),
    ...([
        ['rFieldTypeId', 'Field type', 'fieldTypeName'], ['crsId', 'Coordinate reference system', 'crsName'],
        ['rDataAccessCategoryId', 'Data access category', null],
    ] as const).map(([key, label, copyTo]) => ({ key, label, kind: 'lookup', required: false, maxLength: null, copyTo })),
    { key: 'xCoordinate', label: 'X coordinate', kind: 'decimal', required: false, maxLength: null, copyTo: null },
    { key: 'yCoordinate', label: 'Y coordinate', kind: 'decimal', required: false, maxLength: null, copyTo: null },
    { key: 'isActive', label: 'Active', kind: 'boolean', required: false, maxLength: null, copyTo: null },
]
type Value = string | boolean | null
export type RecordAction = { mode: 'view' | 'edit' | 'delete' | 'create'; id: number; name: string }

const coordinateLimits: Record<string, number> = {
    xCoordinate: 90, yCoordinate: 180, bottomHoleXLon: 180, bottomHoleYLat: 90,
}

function wellFieldError(field: Field, value: Value | undefined, badInput: boolean, checkGeographicCoordinates: boolean) {
    const text = String(value ?? '').trim()
    if (badInput) return field.kind === 'date' ? 'Enter a valid date.' : 'Enter a valid number.'
    if (!text) return field.required ? field.label + ' is required.' : ''
    if (field.maxLength != null && text.length > field.maxLength) {
        return 'Use ' + field.maxLength + ' characters or fewer.'
    }
    if (field.kind === 'smallint' || field.kind === 'bigint') {
        const bits = field.kind === 'smallint' ? 16 : 64
        if (!/^[+-]?\d+$/.test(text)) return 'Enter a whole number.'
        const number = BigInt(text)
        if (BigInt.asIntN(bits, number) !== number) return 'Enter a signed ' + bits + '-bit integer.'
    }
    if (field.kind === 'date') {
        const date = new Date(text + 'T00:00:00Z')
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.startsWith('0000-') ||
            !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) return 'Enter a valid date.'
    }
    if (['integer', 'decimal', 'lookup'].includes(field.kind)) {
        const number = Number(text)
        if (!Number.isFinite(number)) return 'Enter a valid number.'
        if (field.kind === 'integer' && (!Number.isInteger(number) || number < -2147483648 || number > 2147483647)) {
            return 'Enter a whole number between −2,147,483,648 and 2,147,483,647.'
        }
        if (field.kind === 'lookup' && (!Number.isSafeInteger(number) || number <= 0)) return 'Select a valid option.'
        const limit = coordinateLimits[field.key]
        if (checkGeographicCoordinates && limit && Math.abs(number) > limit) return 'Enter a coordinate between −' + limit + ' and ' + limit + '.'
    }
    return ''
}

function formValues(detail: Detail) {
    return Object.fromEntries(detail.fields.map(field => {
        const value = detail.record[field.key]
        return [field.key, typeof value === 'boolean' || value == null
            ? value ?? null : field.kind === 'date' ? String(value).slice(0, 10) : String(value)]
    })) as Record<string, Value>
}

function findRecordInput(key: string) {
    const element = document.getElementById('record-field-' + key)
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) return element
    return element?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
}

function WellReferenceInput({ field, value, disabled, onSelect }: {
    field: Field; value: Value; disabled: boolean; onSelect: (field: Field, option: Option | null) => void
}) {
    const query = recordApi.useWellReferenceQuery(field.key, { refetchOnMountOrArgChange: 300 })
    const options = query.data ?? []
    return <>
        <Autocomplete options={options} loading={query.isFetching} disabled={disabled}
            placeholder={query.isLoading ? 'Loading options…' : 'Select ' + field.label.toLowerCase()}
            getOptionLabel={option => option.label + ' (#' + option.id + ')'}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            value={options.find(option => String(option.id) === value) ?? (value ? { id: Number(value), label: 'Selected record', copyValue: null } : null)}
            onChange={(_, option) => onSelect(field, option)}
            slotProps={{ listbox: { sx: { zIndex: 1400 } } }} />
        {query.isError && <FormHelperText>Could not load options. <JoyButton size="sm" onClick={() => query.refetch()}>Retry</JoyButton></FormHelperText>}
    </>
}

const LocationMap = dynamic(() => import('@/features/catalog/catalog-map'), { ssr: false, loading: () => <FormLoading label="Loading map…" /> })
const ignoreMapSelection = () => {}

function WellLocation({ values, id, name }: { values: Record<string, Value>; id: number; name: string }) {
    const { data } = recordApi.useWellReferenceQuery('crsId', { skip: !values.crsId })
    const system = values.crsId ? data?.find(option => String(option.id) === values.crsId)?.label : values.crsName
    const latitude = Number(values.xCoordinate)
    const longitude = Number(values.yCoordinate)
    const supported = ['4326', 'EPSG4326', 'WGS84'].includes(String(system ?? '').trim().toUpperCase().replace(/[ :-]/g, ''))
    const valid = !!values.xCoordinate && !!values.yCoordinate && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    const points = useMemo(() => [{ id, name, dataset: 'Wells', x: longitude, y: latitude }], [id, name, longitude, latitude])
    return <Box sx={{ gridColumn: '1 / -1' }}>
        <Box sx={{ mb: 1, fontSize: 'sm' }}>Coordinate system: {system || 'Not specified'}</Box>
        {supported && valid
            ? <LocationMap points={points} selected={'Wells:' + id} onSelect={ignoreMapSelection} height={220} label="Well location preview" />
            : <Box sx={{ fontSize: 'sm' }}>Select WGS 84 and enter a valid latitude and longitude to preview the location.</Box>}
    </Box>
}

export default function RecordEditor({ table, action, onClose, onChanged, onRelated }: {
    table: string; action: RecordAction; onClose: () => void; onChanged: () => void; onRelated?: (table: string, id: number, name: string) => void
}) {
    const creating = action.mode === 'create'
    const wellbore = table === 'wellbores'
    const fieldRecord = table === 'field-records'
    const formation = table === 'formations'
    const wellDrawer = formation || table === 'well-master' || wellbore || fieldRecord
    const creatingFromList = creating && (wellbore || formation)
    const creatingField = creating && fieldRecord
    const path = creating ? 'wells/form' : 'well-records/' + table + '/' + action.id
    const record = recordApi.useRecordDetailQuery(path, { skip: action.mode === 'delete' || creatingFromList || creatingField, refetchOnMountOrArgChange: creating ? 300 : 30 })
    const template = recordApi.useRecordListQuery(formation ? 'formations' : 'wellbores', { skip: !creatingFromList })
    const fieldLookups = assetsApi.useGetFieldLookupsQuery(undefined, { skip: !creatingField })
    const query = creatingFromList ? template : creatingField ? fieldLookups : record
    const source = useMemo(() => creatingFromList
        ? template.currentData && { ...template.currentData, record: wellboreDefaults }
        : creatingField ? {
            fields: fieldTemplate, record: { isActive: true },
            lookups: Object.fromEntries(Object.entries(fieldLookups.currentData ?? {}).map(([key, options]) =>
                [key, options.map(option => ({ ...option, copyValue: option.label }))])),
        } : record.currentData, [creatingFromList, creatingField, template.currentData, fieldLookups.currentData, record.currentData])
    const [mutate, { isLoading: updating }] = recordApi.useChangeRecordMutation()
    const [createWell, { isLoading: adding }] = assetsApi.useCreateWellMutation()
    const [createField, { isLoading: addingField }] = assetsApi.useCreateFieldMutation()
    const saving = updating || adding || addingField
    const dispatch = useDispatch()
    const [detail, setDetail] = useState<Detail>()
    const [values, setValues] = useState<Record<string, Value>>({})
    const loading = action.mode !== 'delete' && !detail && !query.isError
    const [error, setError] = useState('')
    const [discard, setDiscard] = useState<(() => void) | null>(null)
    const [drawerOpen, setDrawerOpen] = useState(!wellDrawer && action.mode !== 'delete')

    useEffect(() => {
        if (action.mode !== 'delete') setDrawerOpen(true)
    }, [action.mode])
    const readonly = action.mode === 'view'
    const baseline = useMemo(() => detail ? formValues(detail) : {}, [detail])
    const dirty = !!detail && detail.fields.some(field => values[field.key] !== baseline[field.key])
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
    const [focusKey, setFocusKey] = useState('')
    const groups = useMemo(() => {
        const fields = detail?.fields ?? []
        if (!wellDrawer) return [{ label: '', fields }]
        const sections = formation ? [
            { label: 'Identification', keys: ['formationName', 'shortName', 'longName', 'isActive'] },
            { label: 'Formation attributes', keys: ['testBit', 'attrSmallint', 'attrInt', 'attrBigint'] },
        ] : fieldRecord ? [
            { label: 'Identification', keys: ['fieldName', 'fieldAbbreviation', 'isActive'] },
            { label: 'Classification', keys: ['rFieldTypeId', 'fieldTypeName', 'rDataAccessCategoryId'] },
            { label: 'Location', keys: ['xCoordinate', 'yCoordinate', 'crsId', 'crsName'] },
            { label: 'Source and remarks', keys: ['sourceName', 'uidref', 'remark'] },
        ] : wellbore ? [
            { label: 'Identification', keys: ['wellboreName', 'wellboreUwi', 'wellboreNumber', 'wellId', 'wellUwi', 'parentWellboreId', 'parentWellboreUwi', 'isActive'] },
            { label: 'Location', keys: ['fieldId', 'fieldName', 'xCoordinate', 'yCoordinate', 'crsId', 'crsName', 'bhXCoordinate', 'bhYCoordinate', 'bhCrsId', 'bhCrsName'] },
            { label: 'Lifecycle dates', keys: ['spudDate', 'spudDateTz', 'rTimezoneId', 'completionDate'] },
            { label: 'Depth and measurements', keys: ['drillTd', 'plugbackDepth', 'kickOffDepth', 'formationAtTd', 'depthDatumId', 'depthDatum', 'depthDatumElev', 'kbElev', 'groundElev', 'derrickFloorElev', 'waterDepth'] },
        ] : [
            { label: 'Identification', keys: ['wellName', 'uwi', 'wellAliasName', 'wellOwner', 'offshoreInd', 'isActive'] },
            { label: 'Location', keys: ['fieldId', 'fieldName', 'xCoordinate', 'yCoordinate', 'crsId', 'crsName', 'bottomHoleXLon', 'bottomHoleYLat'] },
            { label: 'Lifecycle dates', keys: ['spudDate', 'spudDateTz', 'rTimezoneId', 'completionDate', 'productionStartDate', 'abandonmentDate', 'expiryDate'] },
            { label: 'Depth and measurements', keys: ['deepestDepth', 'maxTvd', 'depthDatumId', 'depthDatum', 'depthDatumElev', 'groundElev', 'logTd', 'netPay', 'plugbackDepth', 'waterAcousticVel', 'waterDepth', 'waterDepthDatum'] },
        ]
        const assigned = new Set(sections.flatMap(section => section.keys))
        return [
            ...sections.map(section => ({ label: section.label, fields: section.keys.flatMap(key => fields.filter(field => field.key === key)) })),
            { label: 'Operations and references', fields: fields.filter(field => !assigned.has(field.key)) },
        ].filter(section => section.fields.length)
    }, [detail, wellDrawer, wellbore, fieldRecord, formation])

    useEffect(() => {
        if (!focusKey) return
        const field = findRecordInput(focusKey)
        const section = field?.closest('details')
        if (section) section.open = true
        field?.focus()
        setFocusKey('')
    }, [focusKey])

    useEffect(() => {
        if (!detail && source) {
            setDetail(source)
            setValues(formValues(source))
        }
    }, [detail, source])

    useEffect(() => {
        const navigate = (event: Event) => {
            if (!dirty && !saving) return
            event.preventDefault()
            if (!saving) setDiscard(() => (event as CustomEvent<() => void>).detail)
        }
        const unload = (event: BeforeUnloadEvent) => { if (dirty || saving) event.preventDefault() }
        window.addEventListener('osdu:navigate', navigate)
        window.addEventListener('beforeunload', unload)
        return () => {
            window.removeEventListener('osdu:navigate', navigate)
            window.removeEventListener('beforeunload', unload)
        }
    }, [dirty, saving])

    function finishClose() {
        if (action.mode === 'delete') onClose()
        else setDrawerOpen(false)
    }

    function close() {
        if (saving) return
        if (dirty) setDiscard(() => finishClose)
        else finishClose()
    }

    function setValue(key: string, value: Value) {
        setValues(current => ({ ...current, [key]: value }))
        setFieldErrors(current => ({ ...current, [key]: '' }))
    }

    function select(field: Field, option: Option | null) {
        setFieldErrors(current => ({ ...current, [field.key]: '' }))
        setValues(current => {
            const next = { ...current, [field.key]: option ? String(option.id) : null }
            if (field.copyTo) next[field.copyTo] = option?.copyValue ?? null
            return next
        })
    }

    async function persist() {
        const removing = action.mode === 'delete'
        if (saving || (!removing && (!detail || readonly || (!creating && !dirty)))) return
        if (!removing && detail) {
            const invalid = groups.flatMap(group => group.fields.flatMap(field => {
                const input = findRecordInput(field.key)
                const message = wellDrawer
                    ? wellFieldError(field, values[field.key], input?.validity.badInput ?? false, table === 'well-master')
                    : field.required && !String(values[field.key] ?? '').trim() ? field.label + ' is required.' : ''
                return message ? [[field.key, message] as const] : []
            }))
            if (invalid.length) {
                setFieldErrors(Object.fromEntries(invalid))
                setFocusKey(invalid[0][0])
                return
            }
        }
        const changes = Object.fromEntries(detail?.fields.filter(field => creating ? values[field.key] != null : values[field.key] !== baseline[field.key]).map(field => {
            const value = values[field.key]
            if (typeof value !== 'string') return [field.key, value]
            const text = value.trim()
            return [field.key, !text ? null : ['lookup', 'integer', 'smallint', 'decimal'].includes(field.kind) ? Number(text) : text]
        }) ?? [])
        setError('')
        try {
            if (creatingField) await createField(changes).unwrap()
            else if (creating && !creatingFromList) await createWell(changes).unwrap()
            else await mutate({ path: creatingFromList ? 'well-records/' + table : path, creating: creatingFromList, removing, changes }).unwrap()
            const tags = { 'well-master': 'Well', 'field-records': 'Field',
                facilities: 'Facility', 'coordinate-reference-systems': 'Crs' } as const
            const tag = tags[table as keyof typeof tags]
            if (tag && !creating) dispatch(assetsApi.util.invalidateTags([tag]))
            onChanged()
            finishClose()
        } catch (failure) {
            const response = failure as { status?: number; data?: { message?: string; errors?: Record<string, string[]> } }
            const mapped = Object.fromEntries(Object.entries(response.data?.errors ?? {}).flatMap(([key, messages]) => {
                const field = detail?.fields.find(item => item.key.toLowerCase() === key.replace(/^\$\./, '').toLowerCase())
                return field ? [[field.key, messages.join(' ')]] : []
            }))
            if (Object.keys(mapped).length) {
                setFieldErrors(mapped)
                setFocusKey(Object.keys(mapped)[0])
                return
            }
            setError(response.data?.message || (response.status === 404 ? 'This record no longer exists.' : 'Unable to save the change.'))
        }
    }

    if (action.mode === 'delete') return <Dialog open onClose={close}>
        <DialogTitle>Delete record?</DialogTitle>
        <DialogContent>{error && <Alert severity="error">{error}</Alert>}Delete “{action.name}”?</DialogContent>
        <DialogActions>
            <Button disabled={saving} onClick={close}>Cancel</Button>
            <Button color="error" disabled={saving} onClick={() => void persist()}>{saving ? 'Deleting…' : 'Delete'}</Button>
        </DialogActions>
    </Dialog>

    const title = <>{creating ? 'Add' : readonly ? 'View' : 'Edit'} {action.name}</>
    const form = <Sheet component="form" noValidate onSubmit={event => { event.preventDefault(); void persist() }}
                        sx={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: 'background.surface',
                            borderRadius: wellDrawer ? { xs: 0, sm: 'md' } : 0, overflow: 'hidden', boxShadow: wellDrawer ? 'lg' : 'none' }}>
                        <DrawerHeader>
                        <Box sx={{ position: 'relative', px: 3, py: 2, pr: wellDrawer ? 7 : 3, borderBottom: 1, borderColor: 'divider' }}>
                            {wellDrawer ? <><JoyDialogTitle>{title}</JoyDialogTitle><ModalClose aria-label={formation ? 'Close formation drawer' : fieldRecord ? 'Close field drawer' : wellbore ? 'Close wellbore drawer' : 'Close well drawer'} disabled={saving} onClick={close} /></> : <DrawerTitle>{title}</DrawerTitle>}
                        </Box>
                        </DrawerHeader>
                        <JoyStack spacing={wellDrawer ? 0 : 2} sx={{ flex: 1, minHeight: 0, overflowY: 'auto',
                            px: wellDrawer ? { xs: 2, sm: 3 } : 3, py: wellDrawer ? 2 : 3 }}>
                            {wellDrawer ? <Box sx={{ color: 'text.secondary', fontSize: 'sm' }}>{creating ? 'Required fields are marked.' : 'Record ID ' + action.id}</Box>
                                : <DrawerDescription>Record ID {action.id}</DrawerDescription>}
                            {loading && <FormLoading />}
                            {!detail && query.isError && <JoyAlert color="danger">Unable to load the form. <JoyButton onClick={() => query.refetch()}>Retry</JoyButton></JoyAlert>}
                            {error && <JoyAlert color="danger">{error}</JoyAlert>}
                            {readonly && table === 'well-master' && detail && <Box>
                                <Box component="h3" sx={{ fontWeight: 600 }}>Well summary</Box>
                                <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 1, '& dd': { m: 0, overflowWrap: 'anywhere' } }}>
                                    {Object.entries({ 'UWI': values.uwi, Field: values.fieldName, Status: values.isActive ? 'Active' : 'Inactive',
                                        Latitude: values.xCoordinate, Longitude: values.yCoordinate, 'Spud date': values.spudDate,
                                        'Completion date': values.completionDate, 'Production start': values.productionStartDate }).map(([label, value]) =>
                                        <Box key={label} sx={{ display: 'contents' }}><dt>{label}</dt><dd>{String(value || '—')}</dd></Box>)}
                                </Box>
                                {detail.related && onRelated && <Box sx={{ mt: 2 }}>
                                    <Box component="h3" sx={{ fontWeight: 600 }}>Related records</Box>
                                    {!detail.related.wellbores.length && !detail.related.completions.length && <p>No related wellbores or completions.</p>}
                                    {(['wellbores', 'completions'] as const).map(type => detail.related![type].length > 0 &&
                                        <Box key={type} sx={{ mt: 1 }}><strong>{type === 'wellbores' ? 'Wellbores' : 'Completions'}</strong>
                                            <ul>{detail.related![type].map(item => <li key={item.id}><JoyButton variant="plain" onClick={() => onRelated(type, item.id, item.name)}>{item.name || '#' + item.id}</JoyButton></li>)}</ul>
                                        </Box>)}
                                </Box>}
                            </Box>}
                            {groups.map((group, index) => <Box key={group.label} component={group.label ? 'details' : 'div'}
                                {...(group.label ? { open: wellDrawer || index === 0 } : {})}
                                sx={!group.label ? {} : wellDrawer
                                    ? { py: 2.5, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 } }
                                    : { border: '1px solid', borderColor: 'divider', borderRadius: 'sm', p: 2 }}>
                                {group.label && <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 600,
                                    fontSize: wellDrawer ? 'md' : undefined }}>{group.label}{group.fields.some(field => fieldErrors[field.key]) && <Box component="span" sx={{ ml: 1, color: 'danger.plainColor' }}>· Check inputs</Box>}</Box>}
                                <Box sx={{ mt: group.label ? 2 : 0, display: 'grid', gap: 2,
                                    gridTemplateColumns: wellDrawer ? { xs: 'minmax(0,1fr)', sm: 'repeat(2,minmax(0,1fr))' } : 'minmax(0,1fr)' }}>
                            {group.fields.map(field => {
                                const options = (source ?? detail)?.lookups[field.key] ?? []
                                const value = values[field.key]
                                const copied = (creatingField && ['crsName', 'fieldTypeName'].includes(field.key)) ||
                                    detail?.fields.some(source => source.copyTo === field.key && values[source.key])
                                const multiline = field.key === 'remark' || (field.maxLength ?? 0) >= 1000
                                return <FormControl key={field.key} id={'record-field-' + field.key} error={!!fieldErrors[field.key]} required={field.required && !readonly}
                                    sx={wellDrawer && multiline ? { gridColumn: '1 / -1' } : undefined}>
                                    <FormLabel>{(table === 'well-master' || table === 'field-records') && field.key === 'xCoordinate' ? 'X Coordinate (WGS 84 latitude)'
                                        : (table === 'well-master' || table === 'field-records') && field.key === 'yCoordinate' ? 'Y Coordinate (WGS 84 longitude)'
                                        : field.label}</FormLabel>
                                    {field.kind === 'nullableBoolean' ? <select aria-label={field.label} disabled={saving || readonly}
                                        value={value == null ? '' : String(value)} onChange={event => setValue(field.key,
                                            event.target.value === '' ? null : event.target.value === 'true')}>
                                        <option value="">Unspecified</option><option value="true">Yes</option><option value="false">No</option>
                                    </select> : field.kind === 'boolean' ? <Checkbox disabled={saving || readonly} checked={value === true}
                                        onChange={event => setValue(field.key, event.target.checked)} />
                                        : field.kind === 'lookup' && table === 'well-master' ? <WellReferenceInput field={field} value={value} disabled={saving || readonly} onSelect={select} />
                                        : field.kind === 'lookup' ? <Autocomplete
                                            options={options} loading={query.isFetching} disabled={saving || readonly || (creatingField && query.isError)}
                                            getOptionLabel={option => option.label ? option.label + ' (#' + option.id + ')' : '#' + option.id}
                                            isOptionEqualToValue={(a, b) => a.id === b.id}
                                            value={options.find(option => String(option.id) === value) ?? null}
                                            onChange={(_, option) => select(field, option)}
                                            slotProps={{ listbox: { sx: { zIndex: 1400 } } }}
                                        /> : multiline ? <Textarea
                                            disabled={saving} readOnly={readonly || copied} minRows={3}
                                            value={String(value ?? '')} onChange={event => setValue(field.key, event.target.value)}
                                            slotProps={{ textarea: { maxLength: field.maxLength ?? undefined } }} />
                                            : <Input disabled={saving} readOnly={readonly || copied}
                                                type={field.kind === 'date' ? 'date' : ['text', 'bigint', 'smallint'].includes(field.kind) ? 'text' : 'number'}
                                                value={String(value ?? '')} onChange={event => setValue(field.key, event.target.value)}
                                                slotProps={{ input: { maxLength: field.maxLength ?? undefined,
                                                    onBlur: wellDrawer && !readonly ? event => {
                                                        const input = event.currentTarget
                                                        const message = wellFieldError(field, input.value, input.validity.badInput, table === 'well-master')
                                                        setFieldErrors(current => ({ ...current, [field.key]: message }))
                                                    } : undefined,
                                                    step: field.kind === 'integer' ? 1 : field.kind === 'decimal' ? 'any' : undefined } }} />}
                                    {fieldErrors[field.key] && <FormHelperText>{fieldErrors[field.key]}</FormHelperText>}
                                    {field.kind === 'lookup' && query.isError && <FormHelperText>
                                        Could not refresh options. <JoyButton size="sm" onClick={() => query.refetch()}>Retry</JoyButton>
                                    </FormHelperText>}
                                </FormControl>
                            })}
                                    {table === 'well-master' && group.label === 'Location' && <WellLocation values={values} id={action.id} name={String(values.wellName || 'Well')} />}
                                </Box>
                            </Box>)}
                        </JoyStack>
                        <DrawerFooter>
                        <JoyStack direction="row" spacing={1} sx={{ justifyContent: wellDrawer ? 'flex-end' : 'space-between', flexShrink: 0, p: 2, borderTop: 1, borderColor: 'divider' }}>
                            <JoyButton variant="outlined" color="neutral" disabled={saving} onClick={close}>{readonly ? 'Close' : 'Cancel'}</JoyButton>
                            {!readonly && <JoyButton variant="solid" type="submit" disabled={saving || !detail || (!creating && !dirty)}>
                                {saving ? <><OrbitRing className="size-4" /> Saving…</> : creating ? 'Save ' + action.name : 'Save changes'}
                            </JoyButton>}
                        </JoyStack>
                        </DrawerFooter>
                    </Sheet>

    return <>
        {wellDrawer ? <WellRecordDrawer open={drawerOpen} onClose={close} onExited={onClose}>{form}</WellRecordDrawer>
            : <Drawer open={drawerOpen} swipeDirection="right"
                onOpenChange={open => { if (!open) close() }}
                onOpenChangeComplete={open => { if (!open) onClose() }}>
                <DrawerContent><CssVarsProvider theme={joyTheme}>{form}</CssVarsProvider></DrawerContent>
            </Drawer>}
        {wellDrawer ? <CssVarsProvider theme={joyTheme}><JoyModal open={!!discard} onClose={() => setDiscard(null)}>
            <JoyModalDialog role="alertdialog" aria-labelledby="well-discard-title">
                <JoyDialogTitle id="well-discard-title">Discard unsaved changes?</JoyDialogTitle>
                <JoyDialogActions>
                    <JoyButton variant="solid" onClick={() => setDiscard(null)}>Keep editing</JoyButton>
                    <JoyButton variant="outlined" color="danger" onClick={() => { const next = discard; setDiscard(null); next?.() }}>Discard</JoyButton>
                </JoyDialogActions>
            </JoyModalDialog>
        </JoyModal></CssVarsProvider> : <Dialog open={!!discard} onClose={() => setDiscard(null)}>
            <DialogTitle>Discard unsaved changes?</DialogTitle>
            <DialogActions>
                <Button onClick={() => setDiscard(null)}>Keep editing</Button>
                <Button color="error" onClick={() => { const next = discard; setDiscard(null); next?.() }}>Discard</Button>
            </DialogActions>
        </Dialog>}
    </>
}
