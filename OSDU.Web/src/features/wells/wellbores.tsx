'use client'

import { useMemo, useState } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, IconButton, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import FilterIcon from '@mui/icons-material/FilterAltOutlined'
import RefreshIcon from '@mui/icons-material/Refresh'
import RecordEditor, { recordApi, type RecordAction } from '@/features/master-data/record-editor'
import OrgUnitTypeGrid from '@/features/master-data/org-unit-type-grid'

const columns = [
    { key: 'wellboreName', label: 'Wellbore' }, { key: 'wellboreUwi', label: 'Wellbore UWI' },
    { key: 'wellUwi', label: 'Well UWI' }, { key: 'fieldName', label: 'Field' },
    { key: 'wellboreNumber', label: 'Wellbore number' }, { key: 'spudDate', label: 'Spud date' },
    { key: 'completionDate', label: 'Completion date' }, { key: 'drillTd', label: 'Drilled TD' },
    { key: 'isActive', label: 'Status' },
]
const emptyFilters = { wellId: '', fieldId: '', parentWellboreId: '' }
const filterFields = [
    ['wellId', 'Well'], ['fieldId', 'Field'], ['parentWellboreId', 'Parent wellbore'],
] as const

export default function Wellbores() {
    const { data, isFetching, isError, refetch } = recordApi.useRecordListQuery('wellbores')
    const [draft, setDraft] = useState(emptyFilters)
    const [filters, setFilters] = useState(emptyFilters)
    const [action, setAction] = useState<RecordAction>()
    const [saved, setSaved] = useState(false)
    const filterCount = Object.values(filters).filter(Boolean).length
    const rows = useMemo(() => (data?.rows ?? [])
        .filter(row => filterFields.every(([key]) => !filters[key] || String(row[key]) === filters[key]))
        .map(row => ({
            ...row,
            wellboreName: row.wellboreName || row.wellboreUwi,
            spudDate: typeof row.spudDate === 'string' ? row.spudDate.slice(0, 10) : row.spudDate,
            completionDate: typeof row.completionDate === 'string' ? row.completionDate.slice(0, 10) : row.completionDate,
        })), [data, filters])
    const activeCount = data?.rows.filter(row => row.isActive).length ?? 0

    function open(mode: RecordAction['mode'], row?: Record<string, unknown>) {
        setSaved(false)
        setAction(row ? { mode, id: Number(row.wellboreId), name: String(row.wellboreName ?? row.wellboreId) }
            : { mode, id: 0, name: 'wellbore' })
    }

    return <Stack spacing={2} sx={{ mt: 2, minWidth: 0 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
            <Box>
                <Typography variant="h4" component="h1" sx={{ fontWeight: 700, letterSpacing: '-0.035em' }}>Wellbores</Typography>
                {data && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {activeCount} active &middot; {data.rows.length - activeCount} inactive
                </Typography>}
            </Box>
            <Button variant="contained" disableElevation startIcon={<AddIcon />} onClick={() => open('create')}>Add wellbore</Button>
        </Stack>
        {saved && <Alert severity="success" onClose={() => setSaved(false)}>Wellbore changes saved.</Alert>}
        {isError && <Alert severity="error" action={<Button onClick={refetch}>Retry</Button>}>Unable to refresh wellbores.</Alert>}
        <Paper component="section" aria-label="Wellbore filters" variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
            <Accordion disableGutters elevation={0}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 2, '& .MuiAccordionSummary-content': { alignItems: 'center', gap: 1 } }}>
                    <FilterIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle2">Filters</Typography>
                    {!!filterCount && <Chip size="small" color="primary" variant="outlined" label={filterCount + ' applied'} />}
                </AccordionSummary>
                <AccordionDetails>
                    <Box component="form" onSubmit={event => { event.preventDefault(); setFilters(draft) }}
                        sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3,minmax(0,1fr))' }, gap: 1.5 }}>
                        {filterFields.map(([key, label]) => <TextField key={key} select size="small" label={label}
                            value={draft[key]} onChange={event => setDraft(previous => ({ ...previous, [key]: event.target.value }))}>
                            <MenuItem value="">Any {label.toLowerCase()}</MenuItem>
                            {(data?.lookups[key] ?? []).map(option => <MenuItem key={option.id} value={String(option.id)}>{option.label || '#' + option.id}</MenuItem>)}
                        </TextField>)}
                        <Stack direction="row" spacing={1} sx={{ gridColumn: '1 / -1', justifyContent: 'flex-end' }}>
                            <Button onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters) }}>Reset</Button>
                            <Button variant="contained" type="submit">Apply filters</Button>
                        </Stack>
                    </Box>
                </AccordionDetails>
            </Accordion>
        </Paper>
        <Paper variant="outlined" sx={{ borderRadius: 2, minWidth: 0, p: 2 }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 1 }}>
                <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 550 }}>Wellbore records</Typography>
                {data && <Chip size="small" variant="outlined" label={rows.length} />}
                <IconButton title="Refresh wellbores" aria-label="Refresh wellbores" onClick={refetch} sx={{ ml: 'auto' }}>
                    <RefreshIcon fontSize="small" />
                </IconButton>
            </Stack>
            <OrgUnitTypeGrid rows={rows} loading={isFetching} idKey="wellboreId" nameKey="wellboreName" entityLabel="Wellbores"
                customColumns={columns} onView={row => open('view', row)} onEdit={row => open('edit', row)} onDelete={row => open('delete', row)} />
        </Paper>
        {action && <RecordEditor table="wellbores" action={action} onClose={() => setAction(undefined)} onChanged={() => setSaved(true)} />}
    </Stack>
}
