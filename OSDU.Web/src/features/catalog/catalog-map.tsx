'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Autocomplete, Box, Button, IconButton, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { LocateFixed, MapPin } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import { catalogKey, type CatalogIdentity, type CatalogPoint } from '@/lib/catalog-types'

const emptyPoints: CatalogPoint[] = []

const datasetColors: Record<string, string> = {
    Wells: '#0369a1', Wellbores: '#7c3aed', Fields: '#047857', Facilities: '#b45309',
}
function markerColor(dataset: string) {
    return datasetColors[dataset] ?? '#475569'
}
function fitLocations(instance: L.Map, points: CatalogPoint[]) {
    if (points.length) instance.fitBounds(points.map(({ x, y }) => [y, x] as L.LatLngTuple), {
        paddingTopLeft: [28, 80], paddingBottomRight: [28, 42], maxZoom: 12,
    })
}

export default function CatalogMap({ points = emptyPoints, selected, onSelect, onDetails, height, label }: {
    onDetails?: (point: CatalogIdentity) => void; height?: number; label?: string; points?: CatalogPoint[]; selected: string; onSelect: (point: CatalogIdentity) => void
}) {
    const container = useRef<HTMLDivElement>(null)
    const map = useRef<L.Map | null>(null)
    const markers = useRef<L.LayerGroup | null>(null)

    const active = points.find(point => catalogKey(point) === selected)
    const datasets = useMemo(() => [...new Set(points.map(point => point.dataset))].sort(), [points])
    const onSelectRef = useRef(onSelect)
    useEffect(() => { onSelectRef.current = onSelect }, [onSelect])

    useEffect(() => {
        if (!container.current) return
        const instance = L.map(container.current, { scrollWheelZoom: false }).setView([25, 0], 2)
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(instance)
        instance.zoomControl.setPosition('bottomright')
        L.control.scale({ imperial: false }).addTo(instance)
        map.current = instance
        markers.current = L.layerGroup().addTo(instance)
        const observer = new ResizeObserver(() => instance.invalidateSize())
        observer.observe(container.current)
        return () => {
            observer.disconnect()
            instance.remove()
            map.current = null
            markers.current = null
        }
    }, [])

    useEffect(() => {
        const instance = map.current
        if (instance) fitLocations(instance, points)
    }, [points])

    useEffect(() => {
        const instance = map.current
        const layer = markers.current
        if (!instance || !layer) return
        function draw() {
            if (!instance || !layer) return
            layer.clearLayers()
            const buckets = new Map<string, CatalogPoint[]>()
            for (const point of points) {
                const pixel = instance.project([point.y, point.x])
                const key = point === active ? 'selected' : Math.floor(pixel.x / 44) + ':' + Math.floor(pixel.y / 44)
                const bucket = buckets.get(key)
                if (bucket) bucket.push(point)
                else buckets.set(key, [point])
            }
            for (const bucket of buckets.values()) {
                const point = bucket[0]
                if (bucket.length > 1) {
                    const positions = bucket.map(({ x, y }) => [y, x] as L.LatLngTuple)
                    const bounds = L.latLngBounds(positions)
                    const label = document.createElement('span')
                    label.textContent = String(bucket.length)
                    const cluster = L.marker(bounds.getCenter(), {
                        title: bucket.length + ' records',
                        icon: L.divIcon({ html: label, className: 'osdu-map-cluster', iconSize: [34, 34] }),
                    }).addTo(layer)
                    cluster.on('click', () => {
                        if (instance.getZoom() < 19 && !bounds.getSouthWest().equals(bounds.getNorthEast())) {
                            instance.fitBounds(bounds, { padding: [48, 48], maxZoom: 19 })
                            return
                        }
                        const list = document.createElement('div')
                        list.style.maxHeight = '220px'
                        list.style.overflowY = 'auto'
                        for (const record of bucket) {
                            const button = document.createElement('button')
                            button.type = 'button'
                            button.style.display = 'block'
                            button.textContent = record.name + ' · ' + record.dataset
                            button.onclick = () => onSelectRef.current(record)
                            list.append(button)
                        }
                        cluster.bindPopup(list).openPopup()
                    })
                    continue
                }
                const label = document.createElement('span')
                label.textContent = point.name + ' · ' + point.dataset + ' · ' + point.y.toFixed(6) + ', ' + point.x.toFixed(6)
                const circle = L.circleMarker([point.y, point.x], {
                    radius: point === active ? 10 : 7, color: point === active ? '#172554' : '#fff',
                    fillColor: markerColor(point.dataset), fillOpacity: 1, weight: point === active ? 3 : 2,
                }).bindTooltip(label).on('click', () => onSelectRef.current(point)).addTo(layer)
                if (point === active) circle.bringToFront().openTooltip()
            }
        }
        draw()
        if (active) instance.panTo([active.y, active.x])
        instance.on('zoomend', draw)
        return () => { instance.off('zoomend', draw) }
    }, [points, active])

    return <Box>
        <style>{`.osdu-map-cluster { display: grid; place-items: center; border-radius: 50%;
            background: #254560; border: 2px solid white; color: white; font-weight: 700;
            box-shadow: 0 0 0 4px rgba(37,69,96,.18); }`}</style>
        <Box sx={{ position: 'relative', isolation: 'isolate' }}>
            <div ref={container} role="region" aria-label={label ?? 'OpenStreetMap catalog map'}
                style={{ height: height ?? 'clamp(380px, calc(100dvh - 270px), 880px)', width: '100%', zIndex: 0 }} />
            {onDetails && <Paper elevation={3} sx={{ position: 'absolute', top: 12, left: 12, right: 12, maxWidth: 360, p: 0.75, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Autocomplete size="small" options={points} value={active ?? null}
                    sx={{ flex: 1, minWidth: 0 }} getOptionLabel={point => point.name + ' · ' + point.dataset}
                    getOptionKey={catalogKey} isOptionEqualToValue={(a, b) => catalogKey(a) === catalogKey(b)}
                    onChange={(_, point) => { if (point) onSelect(point) }}
                    forcePopupIcon={false} clearIcon={null} noOptionsText="No matching locations"
                    renderInput={params => <TextField {...params} label="Find a map location" />} />
                <Tooltip title="Fit all mapped locations"><span><IconButton disabled={!points.length}
                    aria-label="Fit all mapped locations" onClick={() => { if (map.current) fitLocations(map.current, points) }}>
                    <LocateFixed size={19} /></IconButton></span></Tooltip>
            </Paper>}
        </Box>
        {onDetails && datasets.length > 0 && <Stack direction="row" aria-label="Marker legend" sx={{ flexWrap: 'wrap', gap: 1.5, px: 2, pt: 1.5 }}>
            {datasets.map(dataset => <Stack key={dataset} direction="row" sx={{ alignItems: 'center', gap: 0.65 }}>
                <Box component="span" sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: markerColor(dataset) }} />
                <Typography variant="caption">{dataset}</Typography>
            </Stack>)}
        </Stack>}
        {onDetails && active && <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mx: 1.5, mt: 1.5, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
            <MapPin size={18} color={markerColor(active.dataset)} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>{active.name}</Typography>
                <Typography variant="caption">{active.dataset} · {active.y.toFixed(6)}, {active.x.toFixed(6)}</Typography>
            </Box>
            <Button size="small" onClick={() => onDetails(active)}>View record</Button>
        </Stack>}
    </Box>
}
