'use client'

import { useMemo, useRef, useState } from 'react'
import { Alert, Autocomplete, Box, Button, IconButton, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { LocateFixed, MapPin, Maximize2, Minimize2, Minus, Plus, Search, Compass } from 'lucide-react'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useCatalogMap, fitLocations, markerColor } from './use-catalog-map'
import './catalog-map.css'

import { catalogKey, type CatalogIdentity, type CatalogPoint } from '@/lib/catalog-types'

const emptyPoints: CatalogPoint[] = []

export default function CatalogMap({ points = emptyPoints, selected, onSelect, onDetails, height, label, status, expanded, onExpand }: {
    status?: string; expanded?: boolean; onExpand?: () => void
    onDetails?: (point: CatalogIdentity) => void; height?: number; label?: string; points?: CatalogPoint[]; selected: string; onSelect: (point: CatalogIdentity) => void
}) {
    const container = useRef<HTMLDivElement>(null)
    const catalog = !!onDetails
    const [threeD, setThreeD] = useState(true)
    const active = points.find(point => catalogKey(point) === selected)
    const datasets = useMemo(() => [...new Set(points.map(point => point.dataset))].sort(), [points])
    const { map, error, retry } = useCatalogMap(container, points, active, onSelect, catalog, threeD)

    const glass = { bgcolor: 'background.paper', backgroundImage: 'none', borderRadius: 3,
        border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 20px #0000000d' }
    return <Box sx={{ p: catalog ? { xs: 1, sm: 1.5 } : 0 }}>
        <Box className={catalog ? 'osdu-catalog-map' : undefined}
            sx={{ position: 'relative', isolation: 'isolate', borderRadius: catalog ? 3 : 0, overflow: 'hidden' }}>
            <div ref={container} role="region" aria-label={label ?? '3D OpenStreetMap catalog map'}
                style={{ height: height ?? 'clamp(500px, calc(100dvh - 220px), 880px)', width: '100%', zIndex: 0 }} />
            {error && <Alert severity="warning" action={<Button onClick={retry}>Retry</Button>}
                sx={{ position: 'absolute', top: catalog ? 122 : 8, left: 10, right: 10 }}>{error}</Alert>}
            {catalog && <>
            <Stack spacing={1} sx={{ position: 'absolute', top: 10, left: 10, right: 10, pointerEvents: 'none' }}>
                <Paper elevation={0} sx={{ ...glass, p: 1.25, pointerEvents: 'auto' }}>
                    <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography variant="subtitle2" component="h2" sx={{ flexGrow: 1 }}>Location map</Typography>
                        <Stack direction="row" aria-label="Marker legend" sx={{ flexWrap: 'wrap', gap: 1 }}>
                            {datasets.map(dataset => <Stack key={dataset} direction="row" sx={{ alignItems: 'center', gap: .5 }}>
                                <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: markerColor(dataset) }} />
                                <Typography variant="caption">{dataset}</Typography>
                            </Stack>)}
                        </Stack>
                        {onExpand && <Tooltip title={expanded ? 'Restore split view' : 'Expand map'}>
                            <IconButton size="small" aria-label={expanded ? 'Restore split view' : 'Expand map'} aria-expanded={expanded} onClick={onExpand}>
                                {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                            </IconButton>
                        </Tooltip>}
                    </Stack>
                </Paper>
                <Paper elevation={0} sx={{ ...glass, px: 1, display: 'flex', alignItems: 'center', gap: .75,
                    width: '100%', maxWidth: 340, boxSizing: 'border-box', pointerEvents: 'auto' }}>
                <Search size={16} aria-hidden="true" />
                <Autocomplete size="small" options={points} value={active ?? null}
                    sx={{ flex: 1, minWidth: 0 }} getOptionLabel={point => point.name + ' · ' + point.dataset}
                    getOptionKey={catalogKey} isOptionEqualToValue={(a, b) => catalogKey(a) === catalogKey(b)}
                    onChange={(_, point) => { if (point) onSelect(point) }}
                    forcePopupIcon={false} clearIcon={null} noOptionsText="No matching locations"
                    renderInput={params => <TextField {...params} placeholder="Find a map location"
                        slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'aria-label': 'Find a map location' } }}
                        sx={{ '& fieldset': { border: 0 }, '& .MuiInputBase-root': { pl: '0 !important' } }} />} />
                </Paper>
            </Stack>
            <Stack spacing={1} sx={{ position: 'absolute', bottom: 30, left: 10, right: 10, pointerEvents: 'none' }}>
                {active && <Paper elevation={0} sx={{ ...glass, p: 1.25, pointerEvents: 'auto', maxWidth: 360 }}>
                    <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                        <Box sx={{ display: 'grid', placeItems: 'center', p: 1, borderRadius: 2, bgcolor: 'action.hover' }}><MapPin size={20} color={markerColor(active.dataset)} /></Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>{active.name}</Typography>
                            <Typography variant="caption" color="text.secondary">{active.dataset}</Typography>
                            <Typography variant="caption" sx={{ display: 'block' }}>{active.y.toFixed(6)}, {active.x.toFixed(6)}</Typography>
                        </Box>
                        <Button size="small" variant="outlined" onClick={() => onDetails?.(active)}>View record</Button>
                    </Stack>
                </Paper>}
                <Paper elevation={0} sx={{ ...glass, px: 1.25, py: .75, display: 'flex', alignItems: 'center', gap: 1, pointerEvents: 'auto', flexWrap: 'wrap' }}>
                    <Typography variant="caption" role="status" sx={{ flex: '1 1 130px', color: 'text.secondary' }}>
                        {status ?? `${points.length} mapped locations · ${datasets.length} datasets`}
                    </Typography>
                    <Stack direction="row" spacing={.5}>
                        <Button size="small" aria-label="Toggle 3D map" aria-pressed={threeD} onClick={() => setThreeD(value => !value)}
                            sx={{ minWidth: 34 }}>{threeD ? '3D' : '2D'}</Button>
                        <Tooltip title="Reset north"><IconButton size="small" aria-label="Reset north" onClick={() => map.current?.easeTo({ bearing: 0 })}><Compass size={18} /></IconButton></Tooltip>
                        <Tooltip title="Fit all mapped locations"><span><IconButton size="small" disabled={!points.length}
                            aria-label="Fit all mapped locations" onClick={() => { if (map.current) fitLocations(map.current, points) }}><LocateFixed size={18} /></IconButton></span></Tooltip>
                        <IconButton size="small" aria-label="Zoom out" onClick={() => map.current?.zoomOut()}><Minus size={18} /></IconButton>
                        <IconButton size="small" aria-label="Zoom in" onClick={() => map.current?.zoomIn()}><Plus size={18} /></IconButton>
                    </Stack>
                </Paper>
            </Stack>
            </>}
        </Box>
    </Box>
}
