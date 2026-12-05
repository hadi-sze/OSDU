'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import * as maplibregl from 'maplibre-gl'
import { LngLatBounds, Map as GLMap, Marker, NavigationControl } from 'maplibre-gl'
import { type CatalogPoint, type CatalogIdentity } from '@/lib/catalog-types'

maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString())

export const datasetColors: Record<string, string> = {
    Wells: '#0369a1', Wellbores: '#7c3aed', Fields: '#047857', Facilities: '#b45309',
}
export const markerColor = (dataset: string) => datasetColors[dataset] ?? '#475569'

export function fitLocations(instance: GLMap, points: CatalogPoint[], catalog = true) {
    if (!points.length) return
    const bounds = new LngLatBounds()
    points.forEach(point => bounds.extend([point.x, point.y]))
    instance.fitBounds(bounds, { padding: catalog ? { top: 140, bottom: 160, left: 36, right: 36 } : 24,
        maxZoom: points.length === 1 ? 16 : 12, duration: 700 })
}

export function useCatalogMap(container: RefObject<HTMLDivElement | null>, points: CatalogPoint[], active: CatalogPoint | undefined,
    onSelect: (point: CatalogIdentity) => void, catalog: boolean, threeD: boolean) {
    const map = useRef<GLMap | null>(null)
    const onSelectRef = useRef(onSelect)
    const [ready, setReady] = useState(false)
    const [error, setError] = useState('')
    const [attempt, setAttempt] = useState(0)
    useEffect(() => { onSelectRef.current = onSelect }, [onSelect])

    useEffect(() => {
        if (!container.current) return
        setReady(false)
        setError('')
        let instance: GLMap
        try {
            instance = new maplibregl.Map({ container: container.current,
                style: 'https://tiles.openfreemap.org/styles/bright', center: [48.65, 31.34], zoom: 4,
                pitch: 50, bearing: -15, maxPitch: 70, maxZoom: 20,
                canvasContextAttributes: { antialias: true }, renderWorldCopies: false })
        } catch {
            setError('The 3D map could not start. Enable WebGL in your browser and retry.')
            return
        }
        map.current = instance
        instance.scrollZoom.disable()
        if (!catalog) instance.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right')
        instance.on('error', () => setError('Some map data could not load. Check your connection or retry.'))
        instance.on('load', () => {
            // OpenFreeMap carries OpenStreetMap building heights in its building tiles.
            instance.addLayer({ id: 'osdu-3d-buildings', type: 'fill-extrusion', source: 'openmaptiles',
                'source-layer': 'building', minzoom: 14, filter: ['!=', ['get', 'hide_3d'], true],
                paint: { 'fill-extrusion-color': '#c6d6df', 'fill-extrusion-opacity': .9,
                    'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 3],
                    'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] } },
            instance.getStyle().layers.find(layer => layer.type === 'symbol')?.id)
            setError('')
            setReady(true)
        })
        const observer = new ResizeObserver(() => instance.resize())
        observer.observe(container.current)
        return () => { observer.disconnect(); instance.remove(); map.current = null }
    }, [container, catalog, attempt])

    useEffect(() => {
        if (ready && map.current) fitLocations(map.current, points, catalog)
    }, [points, ready, catalog])

    useEffect(() => {
        const instance = map.current
        if (!ready || !instance) return
        instance.easeTo({ pitch: threeD ? 50 : 0, duration: 500 })
        instance.setLayoutProperty('osdu-3d-buildings', 'visibility', threeD ? 'visible' : 'none')
    }, [threeD, ready])

    useEffect(() => {
        const instance = map.current
        if (!ready || !instance) return
        let markers: Marker[] = []
        function draw() {
            if (!instance) return
            markers.forEach(marker => marker.remove())
            markers = []
            const buckets = new Map<string, CatalogPoint[]>()
            for (const point of points) {
                const pixel = instance.project([point.x, point.y])
                const key = point === active ? 'selected' : Math.floor(pixel.x / 44) + ':' + Math.floor(pixel.y / 44)
                const bucket = buckets.get(key)
                if (bucket) bucket.push(point)
                else buckets.set(key, [point])
            }
            for (const bucket of buckets.values()) {
                const point = bucket[0]
                const button = document.createElement('button')
                button.type = 'button'
                const bounds = new LngLatBounds()
                bucket.forEach(item => bounds.extend([item.x, item.y]))
                const cluster = bucket.length > 1
                button.className = cluster ? 'osdu-map-cluster' : 'osdu-map-point'
                button.style.setProperty('--marker-color', markerColor(point.dataset))
                button.setAttribute('aria-label', cluster ? bucket.length + ' records' : point.name + ' · ' + point.dataset)
                button.setAttribute('aria-pressed', String(point === active))
                button.title = button.getAttribute('aria-label')!
                if (cluster) button.textContent = String(bucket.length)
                else if (point === active || instance.getZoom() >= 14) {
                    const label = document.createElement('span')
                    label.className = 'osdu-map-point-label'
                    label.textContent = point.name
                    button.append(label)
                }
                button.onclick = event => {
                    event.stopPropagation()
                    if (!cluster) { onSelectRef.current(point); return }
                    if (instance.getZoom() < 19 && (bounds.getWest() !== bounds.getEast() || bounds.getSouth() !== bounds.getNorth())) {
                        instance.fitBounds(bounds, { padding: 100, maxZoom: 19 })
                        return
                    }
                    const list = document.createElement('div')
                    list.className = 'osdu-map-record-list'
                    for (const record of bucket) {
                        const item = document.createElement('button')
                        item.type = 'button'
                        item.textContent = record.name + ' · ' + record.dataset
                        item.onclick = () => { popup.remove(); onSelectRef.current(record) }
                        list.append(item)
                    }
                    const popup = new maplibregl.Popup().setLngLat(bounds.getCenter()).setDOMContent(list).addTo(instance)
                }
                markers.push(new Marker({ element: button }).setLngLat(bounds.getCenter()).addTo(instance))
            }
        }
        draw()
        instance.on('moveend', draw)
        return () => { instance.off('moveend', draw); markers.forEach(marker => marker.remove()) }
    }, [points, active, ready])

    useEffect(() => {
        if (active && ready) map.current?.flyTo({ center: [active.x, active.y], zoom: Math.max(map.current.getZoom(), 16), duration: 1000 })
    }, [active, ready])

    return { map, error, retry: () => setAttempt(value => value + 1) }
}
