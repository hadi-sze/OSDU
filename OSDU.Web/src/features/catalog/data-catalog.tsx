'use client'
import dynamic from 'next/dynamic'
import { assetsApi } from '@/lib/store'
import { catalogKey, filterKeys, type CatalogFilters, type CatalogIdentity, type CatalogRow } from '@/lib/catalog-types'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Autocomplete, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, Paper, Stack, Tab, Tabs, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TableSortLabel, TextField, Typography } from '@mui/material'
import { Card, CardContent, Chip as JoyChip, DialogTitle, ModalClose, Sheet, Typography as JoyTypography } from '@mui/joy'
import WellRecordDrawer from '@/features/wells/well-record-drawer'
import FormLoading from '@/components/loading-ui/form-loading'
import { CalendarDays, ChevronDown, CircleCheck, Clock, Crosshair, Filter, Globe, Factory, Hash, Layers, Drill, Ruler, Tag, Text, UserRound } from 'lucide-react'
import { OrbitRing } from '@/components/loading-ui/orbit-ring'

const CatalogMap = dynamic(() => import('@/features/catalog/catalog-map'), {
    ssr: false,
    loading: () => <Box sx={{ height: 420, p: 2 }}>Loading map…</Box>,
})
const filterSections = ['search', ...filterKeys] as const
type FilterSection = (typeof filterSections)[number]

const datasets = [
    { label: 'Wells', icon: Drill },
    { label: 'Wellbores', icon: Layers },
    { label: 'Fields', icon: Globe },
    { label: 'Facilities', icon: Factory },
]
const emptyFilters = { operator: '', field: '', status: '' }
type Detail = Record<string, unknown>

const propertyGroups = [
    { title: 'Identification', matches: /^(uwi|uidref|well(id|uwi|name|aliasname)|wellbore(id|uwi|name|number)|field(id|name|abbreviation)|facility(id|name|no|shortname|longname)|parentwellbore(id|uwi))$/i },
    { title: 'Location', matches: /coordinate|^crs|^bhcrs|^bottomhole|latitude|longitude|^offshore/i },
    { title: 'Classification and status', matches: /class|profile|type|status|^isactive$|^isvirtual$|^faulted|function/i },
    { title: 'Ownership and operations', matches: /owner|operator|catalogue|^plot/i },
    { title: 'Lifecycle dates', matches: /^(?!row(?:created|changed)).*(?:date|timezone)/i },
    { title: 'Depth and measurements', matches: /depth|elev|diameter|tvd|td$|netpay|^wateracoustic/i },
    { title: 'Source and access', matches: /source|accesscategory|remarks?/i },
    { title: 'Audit history', matches: /^row(?:created|changed)/i },
]

function CatalogProperties({ data }: { data: Detail }) {
    const referenceIds: Record<string, string> = { crsName: 'crsId', wellClass: 'currentClassId', wellProfile: 'rWellProfileId' }
    const pairedIds = new Set(Object.entries(referenceIds)
        .filter(([name]) => data[name] != null && data[name] !== '').map(([, id]) => id))
    const geographic = /^(wgs\s*84|epsg:\s*4326)$/i.test(String(data.crsName ?? '').trim())
    const labels: Record<string, string> = {
        offshoreInd: 'Environment', crsName: 'Coordinate reference system', faultedInd: 'Faulted',
        xCoordinate: geographic ? 'Latitude' : 'X coordinate', yCoordinate: geographic ? 'Longitude' : 'Y coordinate',
    }
    const groups = new Map<string, [string, unknown][]>()
    for (const [key, value] of Object.entries(data)) {
        if (value == null || value === '' || pairedIds.has(key)) continue
        const title = propertyGroups.find(group => group.matches.test(key))?.title ?? 'Other properties'
        const entries = groups.get(title) ?? []
        entries.push([key, value])
        groups.set(title, entries)
    }

    return <Stack spacing={1.5} sx={{ mb: 2 }}>
        {[...propertyGroups.map(group => group.title), 'Other properties'].map(title => {
            const entries = groups.get(title)
            if (!entries) return null
            if (title === 'Location') {
                const rank = (key: string) => key === 'xCoordinate' ? 0 : key === 'yCoordinate' ? 1 : 2
                entries.sort(([a], [b]) => rank(a) - rank(b))
            }
            return <Sheet key={title} component="details" open={title === 'Identification' || title === 'Location'}
                variant="outlined" sx={{ px: 1.5, borderRadius: 'md', bgcolor: 'background.level1',
                    '&[open] > summary svg': { transform: 'rotate(180deg)' },
                    '@media (prefers-reduced-motion: no-preference)': {
                        '& > summary svg': { transition: 'transform 200ms ease' },
                        '@supports (interpolate-size: allow-keywords) and selector(::details-content)': {
                            '&::details-content': {
                                interpolateSize: 'allow-keywords', blockSize: 0, overflow: 'clip', opacity: 0,
                                transition: 'block-size 220ms ease, opacity 180ms ease, content-visibility 220ms allow-discrete',
                            },
                            '&[open]::details-content': { blockSize: 'auto', opacity: 1 },
                        },
                    } }}>
                <Box component="summary" sx={{ cursor: 'pointer', py: 1.25, display: 'flex', justifyContent: 'space-between',
                    alignItems: 'center', '&::-webkit-details-marker': { display: 'none' } }}>
                    <JoyTypography component="span" level="title-sm">{title}</JoyTypography><ChevronDown size={16} aria-hidden />
                </Box>
                <Box component="dl" sx={{ m: 0, pb: 1.5, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1, overflowWrap: 'anywhere' }}>
                    {entries.map(([key, value]) => {
                        const label = labels[key] ?? key.replace(/([a-z0-9])([A-Z])|([A-Z])([A-Z][a-z])/g, '$1$3 $2$4')
                            .replace(/\b(uwi|crs|id|tvd|uid|tz)\b/gi, word => word.toUpperCase())
                        const Icon = detailIcon(key, value)
                        return <Box key={key}>
                            <JoyTypography component="dt" level="body-sm"
                                sx={{ display: 'flex', alignItems: 'baseline', gap: 1, textTransform: 'capitalize',
                                    '& svg': { flexShrink: 0, alignSelf: 'flex-start', mt: '3px' } }}>
                                <Icon size={16} aria-hidden="true" focusable="false" />
                                <span>{label}</span>
                            </JoyTypography>
                            <JoyTypography component="dd" level="title-sm" sx={{ m: 0, pl: '24px' }}>
                                {key === 'offshoreInd' && typeof value === 'boolean' ? (value ? 'Offshore' : 'Onshore')
                                    : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)}
                                {data[referenceIds[key]] != null && <JoyTypography component="span" level="body-xs" sx={{ display: 'block' }}>
                                    {key === 'crsName' ? 'CRS ID' : key === 'wellClass' ? 'Class ID' : 'Profile ID'} {String(data[referenceIds[key]])}
                                </JoyTypography>}
                            </JoyTypography>
                        </Box>
                    })}
                </Box>
            </Sheet>
        })}
    </Stack>
}

function RelatedRecordCard({ entry, onOpen }: { entry: CatalogIdentity; onOpen: () => void }) {
    const Icon = datasets.find(dataset => dataset.label === entry.dataset)?.icon ?? Layers
    const recordType = entry.dataset === 'Fields' ? 'Field' : entry.dataset === 'Wellbores' ? 'Wellbore' : entry.dataset

    return <Card component="button" type="button" onClick={onOpen} orientation="horizontal" variant="outlined"
        sx={{ width: '100%', minWidth: 0, minHeight: 54, p: 0.75, gap: 1, alignItems: 'center',
            borderRadius: 'sm', textAlign: 'left', cursor: 'pointer',
            transition: 'background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
            '@media (hover: hover)': {
                '&:hover': { bgcolor: 'background.level1', borderColor: 'primary.outlinedBorder', boxShadow: 'sm', transform: 'translateY(-2px)' },
            },
            '&:active': { transform: 'translateY(0)' },
            '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover, &:active': { transform: 'none' } },
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.outlinedColor', outlineOffset: 2 } }}>
        <Box sx={{ display: 'grid', placeItems: 'center', width: 34, height: 34, flexShrink: 0,
            borderRadius: 'sm', color: 'primary.softColor', bgcolor: 'primary.softBg' }}>
            <Icon size={18} aria-hidden="true" focusable="false" />
        </Box>
        <CardContent sx={{ justifyContent: 'center', minWidth: 0, gap: 0 }}>
            <JoyTypography component="span" level="title-sm" sx={{ overflowWrap: 'anywhere' }}>{entry.name}</JoyTypography>
            <JoyTypography component="span" level="body-xs">ID {entry.id}</JoyTypography>
        </CardContent>
        <JoyChip component="span" size="sm" variant="soft" color="primary" sx={{ flexShrink: 0 }}>{recordType}</JoyChip>
    </Card>
}

function detailIcon(key: string, value: unknown) {
    const field = key.toLowerCase()
    if (/timezone|datetz/.test(field)) return Clock
    if (/date|timestamp/.test(field)) return CalendarDays
    if (/coordinate|latitude|longitude|^crs|^bhcrs|lon$|lat$/.test(field)) return Crosshair
    if (/owner|operator|createdby|changedby/.test(field)) return UserRound
    if (typeof value === 'boolean' || /status/.test(field)) return CircleCheck
    if (/id$|uwi$|^uid|identifier|number$/.test(field)) return Hash
    if (/depth|elev|tvd|td$|netpay/.test(field)) return Ruler
    if (/name|class|type|category/.test(field)) return Tag
    return typeof value === 'number' ? Hash : Text
}

function ResizeHandle({ label, value, min, max, onChange, step = 10, scale = 1 }: {
    label: string; value: number; min: number; max: number; onChange: (value: number) => void; step?: number; scale?: number
}) {
    const drag = useRef<{ x: number; start: number }>(null)
    const update = (next: number) => onChange(Math.round(Math.max(min, Math.min(max, next))))
    return <Box role="separator" aria-label={label} aria-orientation="vertical" aria-valuenow={value}
        aria-valuemin={min} aria-valuemax={max} tabIndex={0}
        onClick={event => event.stopPropagation()}
        onKeyDown={event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            update(value + (event.key === 'ArrowRight' ? step : -step))
        }}
        onPointerDown={event => {
            if (event.button !== 0) return
            drag.current = { x: event.clientX, start: value }
            event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onLostPointerCapture={() => { drag.current = null }}
        onPointerMove={event => {
            if (drag.current) update(drag.current.start + (event.clientX - drag.current.x) * scale)
        }}
        sx={{ position: 'absolute', zIndex: 3, width: 9, right: -5, top: 0, bottom: 0,
            cursor: 'col-resize', touchAction: 'none', '&:hover, &:focus-visible': { bgcolor: 'primary.light' } }} />
}

export default function DataCatalog() {
    const [tab, setTab] = useState('All datasets')
    const [query, setQuery] = useState('')
    const [search, setSearch] = useState('')
    const [filters, setFilters] = useState<CatalogFilters>(emptyFilters)
    const [page, setPage] = useState(0)
    const [size, setSize] = useState(25)
    const [sort, setSort] = useState({ key: 'Name', desc: false })
    const [selected, setSelected] = useState('')
    const [hasLocation, setHasLocation] = useState(false)
    const [expandedFilters, setExpandedFilters] = useState<FilterSection[]>([])
    const [filtersOpen, setFiltersOpen] = useState(true)
    const [mapExpanded, setMapExpanded] = useState(false)
    const [mapOpen, setMapOpen] = useState(true)
    const [mapVisible, setMapVisible] = useState(false)
    const [filterWidth, setFilterWidth] = useState(175)
    const [resultsShare, setResultsShare] = useState(54)
    const [columnWidths, setColumnWidths] = useState<Record<string, number>>({})
    const [detail, setDetail] = useState<CatalogIdentity>()
    const [drawerOpen, setDrawerOpen] = useState(false)
    function openDetail(entry: CatalogIdentity) {
        setDetail(entry)
        setDrawerOpen(true)
    }
    const [detailData, setDetailData] = useState<{ key: string; data?: Detail; related: CatalogIdentity[]; error?: string }>()
    const grid = useRef<HTMLDivElement>(null)
    const mapPanel = useRef<HTMLDivElement>(null)
    const selectedRow = useRef<HTMLTableRowElement>(null)
    useEffect(() => {
        const timeout = setTimeout(() => { setSearch(query.trim()); setPage(0) }, 250)
        return () => clearTimeout(timeout)
    }, [query])
    
    const params = useMemo(() => ({ ...filters, dataset: tab === 'All datasets' ? '' : tab, search }),
        [filters, tab, search])
    const result = assetsApi.useGetCatalogPageQuery({
        ...params, hasLocation, page, size, sort: sort.key, desc: sort.desc,
    })
    const facets = assetsApi.useGetCatalogFacetsQuery({ ...params, hasLocation }, { skip: !filtersOpen || mapExpanded })
    useEffect(() => {
        if (!mapOpen || mapVisible || !mapPanel.current) return
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) setMapVisible(true)
        }, { rootMargin: '200px' })
        observer.observe(mapPanel.current)
        return () => observer.disconnect()
    }, [mapOpen, mapVisible])
    const map = assetsApi.useGetCatalogMapQuery(params, { skip: !mapOpen || !mapVisible })
    const rows = result.data?.rows ?? []
    const points = map.data?.points
    const showMarkerRow = useCallback((point: CatalogIdentity) => {
        const key = catalogKey(point)
        setSelected(key)
        if (result.data?.rows.some(row => catalogKey(row) === key) && !mapExpanded) {
            requestAnimationFrame(() => selectedRow.current?.scrollIntoView({ block: 'nearest' }))
        } else openDetail(point)
    }, [result.data, mapExpanded])
    const detailKey = detail ? catalogKey(detail) : ''
    useEffect(() => {
        if (!detail) return
        const controller = new AbortController()
        async function read<T>(url: string): Promise<T> {
            const response = await fetch(url, { signal: controller.signal })
            if (!response.ok) throw new Error()
            return response.json()
        }
        Promise.all([
            read<Detail>('/api/catalog/detail/' + detail.dataset + '/' + detail.id),
            read<CatalogIdentity[]>('/api/catalog/related/' + detail.dataset + '/' + detail.id),
        ]).then(([data, related]) => {
            if (!controller.signal.aborted) setDetailData({ key: detailKey, data, related })
        }).catch(() => {
            if (!controller.signal.aborted) setDetailData({ key: detailKey, related: [], error: 'Unable to load record details.' })
        })
        return () => controller.abort()
    }, [detail, detailKey])
    const currentDetail = detailData?.key === detailKey ? detailData : undefined
    const setFilter = (key: keyof CatalogFilters, value: string) => {
        setFilters(current => ({ ...current, [key]: value }))
        setPage(0)
    }
    const columns: { label: string; value: (entry: CatalogRow) => string }[] = [
        { label: 'Name', value: entry => entry.name },
        ...(tab === 'All datasets' ? [{ label: 'Dataset', value: (entry: CatalogRow) => entry.dataset }] : []),
        { label: tab === 'Wells' || tab === 'Wellbores' ? 'UWI' : 'Identifier', value: entry => entry.identifier },
        ...(tab === 'Wells' ? [
            { label: 'Operator', value: (entry: CatalogRow) => entry.operator },
            { label: 'Field', value: (entry: CatalogRow) => entry.field },
        ] : tab === 'Wellbores' ? [
            { label: 'Parent well', value: (entry: CatalogRow) => String(entry.wellUwi ?? '') },
            { label: 'Drilled depth', value: (entry: CatalogRow) => String(entry.drillTd ?? '') },
        ] : []),
        { label: 'Status', value: entry => entry.isActive ? 'Active' : 'Inactive' },
    ]
    function resetFilters() { setFilters(emptyFilters); setHasLocation(false); setPage(0) }
    const showSplit = mapOpen && !mapExpanded
    const showFilters = filtersOpen && !mapExpanded
    const mainColumns = mapExpanded ? 'minmax(0, 1fr)' :
        `minmax(0, ${showSplit ? resultsShare : 100}fr) minmax(0, ${showSplit ? 100 - resultsShare : 0}fr)`
    const gridColumns = `${showFilters ? filterWidth + 12 : 0}px ${mainColumns}`
    const filterMotion = '240ms cubic-bezier(.2, 0, 0, 1)'
    return <Stack spacing={2} sx={{ width: '100%', minWidth: 0, containerType: 'inline-size' }}>
        <Alert severity="info" variant="outlined" role="note" sx={{ '& .MuiAlert-message': { py: .5 } }}>
            <Typography variant="subtitle2" component="h2" sx={{ mb: .5 }}>How to use the Data Catalog</Typography>
            <Typography variant="body2">
                Browse wells, wellbores, fields, and facilities in one place. Choose a dataset tab, then search by name,
                identifier, field, or operator. Use <strong>Filters</strong> to narrow the results and select <strong>View</strong> to
                open a record and follow links to related records.
            </Typography>
            <Typography variant="body2" sx={{ mt: .5 }}>
                Use <strong>Show map</strong> to plot matching records with valid coordinates. Select a marker to find
                its record, or check <strong>Has location</strong> to limit results to records that can be plotted.
            </Typography>
        </Alert>
        <Paper variant="outlined" sx={{ px: 2, pt: 2 }}>
            <TextField fullWidth size="small" label="Search catalog" placeholder="Name, identifier, field or operator" value={query}
                onChange={event => { setQuery(event.target.value); setPage(0) }} />
            <Tabs value={tab} variant="scrollable" scrollButtons="auto" aria-label="Datasets"
                sx={{ mt: 1, pb: 1, '& .MuiTabs-list': { gap: 1 },
                    '& .MuiTabs-indicator': { display: 'none' },
                    '& .MuiTab-root': { minHeight: 40, px: 2, border: 1, borderColor: 'divider', borderRadius: 1 },
                    '& .MuiTab-root.Mui-selected': { bgcolor: 'primary.main', color: 'primary.contrastText' } }} onChange={(_, value: string) => { setTab(value); setSort({ key: 'Name', desc: false }); setSelected(''); resetFilters() }}>
                <Tab value="All datasets" label="All datasets" />
                {datasets.map(source => <Tab key={source.label} value={source.label} label={source.label} icon={<source.icon size={15} />} iconPosition="start" />)}
            </Tabs>
        </Paper>
        {result.isError && <Alert severity="error" action={<Button onClick={() => {
            void result.refetch()
        }}>Retry</Button>}>Could not load catalog results.</Alert>}
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <Button variant="outlined" size="small" aria-expanded={showFilters} aria-controls="catalog-filters" disabled={mapExpanded}
                onClick={() => setFiltersOpen(open => !open)}>{filtersOpen ? 'Hide filters' : 'Show filters'}</Button>
            <FormControlLabel label="Has location" control={<Checkbox checked={hasLocation}
                onChange={event => { setHasLocation(event.target.checked); setPage(0) }} />} />
            <Button variant="outlined" size="small" aria-expanded={mapOpen} aria-controls="catalog-map"
                onClick={() => { setMapOpen(open => !open); setMapExpanded(false) }}>{mapOpen ? 'Hide map' : 'Show map'}</Button>
            {filterKeys.filter(key => filters[key]).map(key => <Chip key={key} size="small"
                label={key[0].toUpperCase() + key.slice(1) + ': ' + filters[key]} onDelete={() => setFilter(key, '')} />)}
            {hasLocation && <Chip size="small" label="Has location" onDelete={() => { setHasLocation(false); setPage(0) }} />}
        </Stack>
        <Box ref={grid} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)',
            '& .catalog-panel-resizer': { display: 'none' },
            '@container (min-width: 740px)': {
                gridTemplateColumns: gridColumns, transition: `grid-template-columns ${filterMotion}`,
                '& .catalog-panel-resizer': { display: 'contents' },
                '&:has([role="separator"]:active)': { transition: 'none' },
            },
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }}>
            <Box id="catalog-filters" inert={!showFilters} aria-hidden={!showFilters}
                sx={{ display: 'grid', minWidth: 0, gridTemplateRows: showFilters ? '1fr' : '0fr',
                    transition: `grid-template-rows ${filterMotion}`,
                    '@container (min-width: 740px)': { gridTemplateRows: '1fr', overflow: 'hidden' },
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }}>
                <Box sx={{ display: 'flex', minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
            <Paper variant="outlined" component="aside" aria-label="Catalog filters"
                sx={{ width: '100%', mb: 1.5, position: 'relative', flexShrink: 0,
                    opacity: showFilters ? 1 : 0, transform: showFilters ? 'none' : 'translateY(-12px)',
                    transition: `opacity ${filterMotion}, transform ${filterMotion}`,
                    '@container (min-width: 740px)': { width: filterWidth, mb: 0,
                        transform: showFilters ? 'none' : 'translateX(-24px)' },
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }}>
                <Box className="catalog-panel-resizer"><ResizeHandle label="Resize filters" value={filterWidth}
                    min={125} max={300} onChange={setFilterWidth} /></Box>
                {facets.isError && <Alert severity="warning" action={<Button onClick={() => facets.refetch()}>Retry</Button>}>Filter options unavailable.</Alert>}
                <Stack sx={{ p: 1, borderBottom: 1, borderColor: 'divider' }}>
                    <Typography variant="subtitle2">Filters</Typography>
                    <Stack direction="row" sx={{ flexWrap: 'wrap' }}>
                        <Button size="small" sx={{ px: .5, minWidth: 0 }}
                            onClick={() => setExpandedFilters(expandedFilters.length === filterSections.length ? [] : [...filterSections])}>
                            {expandedFilters.length === filterSections.length ? 'Collapse all' : 'Expand all'}
                        </Button>
                        <Button size="small" sx={{ px: .5, minWidth: 0 }}
                            disabled={!query && !hasLocation && !filterKeys.some(key => filters[key])}
                            onClick={() => { resetFilters(); setQuery('') }}>Clear all</Button>
                    </Stack>
                </Stack>
                {filterSections.map(key => {
                    const label = key === 'search' ? 'Find in dataset' : key[0].toUpperCase() + key.slice(1)
                    const value = key === 'search' ? query : filters[key]
                    return <Accordion key={key} disableGutters elevation={0} square expanded={expandedFilters.includes(key)}
                        onChange={(_, open) => setExpandedFilters(sections => open ? [...sections, key] : sections.filter(section => section !== key))}
                        sx={{ borderBottom: 1, borderColor: 'divider', '&::before': { display: 'none' } }}>
                        <AccordionSummary id={'catalog-filter-' + key} aria-controls={'catalog-filter-panel-' + key}
                            expandIcon={<ChevronDown size={15} />} sx={{ px: 1, minHeight: 40 }}>
                            <Stack direction="row" spacing={.75} sx={{ alignItems: 'center' }}>
                                <Filter size={14} />
                                <Typography variant="body2" color={value ? 'primary.main' : 'text.primary'}>{label}</Typography>
                            </Stack>
                        </AccordionSummary>
                        <AccordionDetails sx={{ px: 1, pt: 0 }}>
                            {key === 'search' ? <TextField fullWidth size="small" label="Find in dataset" value={query}
                                onChange={event => { setQuery(event.target.value); setPage(0) }} />
                                : <Autocomplete size="small" value={filters[key] || null}
                                    options={[...new Set([...(facets.data?.[key] ?? []).map(option => option.value), ...(filters[key] ? [filters[key]] : [])])]}
                                    loading={facets.isFetching} onChange={(_, option) => setFilter(key, option ?? '')}
                                    renderOption={(props, option) => {
                                        const { key: optionKey, ...li } = props
                                        const count = facets.data?.[key].find(item => item.value === option)?.count ?? 0
                                        return <li key={optionKey} {...li}>{option} ({count})</li>
                                    }}
                                    renderInput={props => <TextField {...props} label={label} />} />}
                        </AccordionDetails>
                    </Accordion>
                })}
            </Paper>
                </Box>
            </Box>
            <Paper variant="outlined" aria-busy={result.isFetching} sx={{ minWidth: 0, position: 'relative',
                display: mapExpanded ? 'none' : 'flex', flexDirection: 'column',
                '@container (min-width: 740px)': { mr: showSplit ? 1.5 : 0, transition: `margin-right ${filterMotion}` },
                '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }}>
                {showSplit && <Box className="catalog-panel-resizer"><ResizeHandle label="Resize results and map"
                    value={resultsShare} min={32} max={70} step={2}
                    scale={100 / Math.max(1, (grid.current?.clientWidth ?? 740) - (filtersOpen ? filterWidth + 24 : 12))}
                    onChange={setResultsShare} /></Box>}
                <Typography variant="subtitle2" sx={{ p: 1.5 }}>Total records ({result.data?.total ?? '…'})</Typography>
                <Box sx={{ height: 3 }}>{(result.isFetching || query.trim() !== search) && <LinearProgress aria-label="Updating results" />}</Box>
                <TableContainer sx={{ flex: 1, maxHeight: 'clamp(360px, calc(100dvh - 300px), 850px)' }}>
                    <Table stickyHeader size="small" aria-label="Catalog results" sx={{ width: '100%', tableLayout: 'fixed',
                        minWidth: Math.max(390, 80 + columns.reduce((sum, column) => sum + (columnWidths[column.label] ?? 120), 0)) }}>
                        <colgroup>{columns.map(column => <col key={column.label} style={{ width: columnWidths[column.label] ?? 120 }} />)}<col style={{ width: 80 }} /></colgroup>
                        <TableHead><TableRow>{columns.map(column => <TableCell key={column.label}
                            sortDirection={sort.key === column.label ? (sort.desc ? 'desc' : 'asc') : false}>
                            <TableSortLabel active={sort.key === column.label} direction={sort.key === column.label && sort.desc ? 'desc' : 'asc'}
                                onClick={() => { setSort({ key: column.label, desc: sort.key === column.label && !sort.desc }); setPage(0) }}>
                                {column.label}
                            </TableSortLabel>
                            <ResizeHandle label={'Resize ' + column.label + ' column'} value={columnWidths[column.label] ?? 120}
                                min={90} max={420} onChange={width => setColumnWidths(current => ({ ...current, [column.label]: width }))} />
                        </TableCell>)}<TableCell>Details</TableCell></TableRow></TableHead>
                        <TableBody>
                            {!rows.length && <TableRow><TableCell colSpan={columns.length + 1}>
                                {result.isError ? 'Results unavailable.' : result.data ? 'No matching records.' :
                                    <Stack direction="row" spacing={1}><OrbitRing className="size-5" />Loading datasets…</Stack>}
                            </TableCell></TableRow>}
                            {rows.map(entry => <TableRow key={catalogKey(entry)} hover
                                ref={selected === catalogKey(entry) ? selectedRow : undefined} selected={selected === catalogKey(entry)}
                                onClick={() => setSelected(catalogKey(entry))} sx={{ cursor: 'pointer' }}>
                                {columns.map((column, index) => <TableCell key={column.label} sx={{ overflowWrap: 'anywhere' }}>
                                    {index === 0 ? <Button size="small" onClick={() => setSelected(catalogKey(entry))}>
                                        {entry.name}
                                    </Button> : column.value(entry) || '—'}
                                </TableCell>)}
                                <TableCell><Button size="small" aria-label={'View ' + entry.name} onClick={event => { event.stopPropagation(); openDetail(entry) }}>View</Button></TableCell>
                            </TableRow>)}
                        </TableBody>
                    </Table>
                </TableContainer>
                <TablePagination component="div" sx={{ overflowX: 'auto', '& .MuiTablePagination-toolbar': { px: 1, minWidth: 'max-content' } }} count={result.data?.total ?? 0} page={result.data?.page ?? 0} rowsPerPage={result.data?.size ?? size} rowsPerPageOptions={[10, 25, 50]}
                    onPageChange={(_, next) => setPage(next)} onRowsPerPageChange={event => { setSize(Number(event.target.value)); setPage(0) }} />
            </Paper>
            <Box id="catalog-map" inert={!mapOpen} aria-hidden={!mapOpen}
                sx={{ display: 'grid', minWidth: 0, gridTemplateRows: mapOpen ? '1fr' : '0fr',
                    transition: `grid-template-rows ${filterMotion}`,
                    '@container (min-width: 740px)': { gridTemplateRows: '1fr', overflow: 'hidden',
                        contain: mapOpen ? 'none' : 'size' },
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }}>
                <Box sx={{ minHeight: 0, minWidth: 0, overflow: 'hidden', display: 'flex' }}>
            <Paper ref={mapPanel} variant="outlined"
                sx={{ width: '100%', minWidth: 0, overflow: 'hidden', mt: mapExpanded ? 0 : 1.5,
                    opacity: mapOpen ? 1 : 0, transform: mapOpen ? 'none' : 'translateY(-12px)',
                    transition: `opacity ${filterMotion}, transform ${filterMotion}`,
                    '@container (min-width: 740px)': { mt: 0, transform: mapOpen ? 'none' : 'translateX(24px)' },
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }}>
                {map.isError && <Alert severity="warning" action={<Button onClick={() => map.refetch()}>Retry</Button>}>Map locations unavailable.</Alert>}
                {mapVisible ? <CatalogMap points={points} selected={selected} onSelect={showMarkerRow} onDetails={openDetail}
                    expanded={mapExpanded} onExpand={() => setMapExpanded(expanded => !expanded)}
                    status={map.isFetching ? 'Updating map locations…' : map.data ?
                        `${map.data.mapped} of ${map.data.total} records have locations.` +
                        (map.data.mapped > map.data.points.length ? ` Showing ${map.data.points.length} markers. Narrow the filters to see more.` : '') : 'No mapped locations'} /> :
                    <Box sx={{ height: 500 }} />}
            </Paper>
                </Box>
            </Box>
        </Box>
        {detail && <WellRecordDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} onExited={() => setDetail(undefined)}>
            <Sheet sx={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: 'background.surface',
                borderRadius: { xs: 0, sm: 'md' }, overflow: 'hidden', boxShadow: 'lg' }}>
            <Box sx={{ position: 'relative', px: 3, py: 2, pr: 7, borderBottom: 1, borderColor: 'divider' }}>
                <DialogTitle>{detail.name}</DialogTitle>
                <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <JoyTypography level="body-sm">{detail.dataset}</JoyTypography>
                    {!!(currentDetail?.data?.uwi ?? currentDetail?.data?.wellboreUwi) && <JoyTypography level="body-sm">
                        UWI {String(currentDetail?.data?.uwi ?? currentDetail?.data?.wellboreUwi)}
                    </JoyTypography>}
                    {typeof currentDetail?.data?.isActive === 'boolean' && <JoyChip size="sm" color={currentDetail.data.isActive ? 'success' : 'neutral'}>
                        {currentDetail.data.isActive ? 'Active' : 'Inactive'}
                    </JoyChip>}
                </Stack>
                <ModalClose aria-label="Close catalog details" onClick={() => setDrawerOpen(false)} />
            </Box>
            <Box key={detailKey} sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: { xs: 2, sm: 3 }, py: 2 }}>
                {!currentDetail && <FormLoading label="Loading record details…" />}
                {currentDetail?.error && <Alert severity="error">{currentDetail.error}</Alert>}
                {currentDetail && !currentDetail.error && <>
                    <Typography variant="subtitle2" component="h3">Related records</Typography>
                    {!currentDetail.related.length && <Typography variant="body2" color="text.secondary">No related catalog records.</Typography>}
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
                        maxWidth: 520, gap: 1, mt: 1, mb: 2 }}>
                        {currentDetail.related.map(entry =>
                            <RelatedRecordCard key={catalogKey(entry)} entry={entry} onOpen={() => openDetail(entry)} />)}
                    </Box>
                </>}
                {currentDetail?.data && <CatalogProperties data={currentDetail.data} />}
            </Box>
            <Stack direction="row" sx={{ justifyContent: 'flex-end', p: 2, borderTop: 1, borderColor: 'divider' }}>
                <Button variant="outlined" color="inherit" onClick={() => setDrawerOpen(false)}>Close</Button>
            </Stack>
            </Sheet>
        </WellRecordDrawer>}
    </Stack>
}
