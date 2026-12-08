'use client'

import { useMemo, useState } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Alert, AlertTitle, Box, Button, Chip, IconButton, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import FilterIcon from '@mui/icons-material/FilterAltOutlined'
import RefreshIcon from '@mui/icons-material/Refresh'
import OrgUnitTypeGrid from '@/features/master-data/org-unit-type-grid'
import RecordEditor, { type RecordAction } from '@/features/master-data/record-editor'
import { useGetFieldsQuery, useGetFieldLookupsQuery } from '@/lib/store'

const columns = [
    { key: 'fieldName', label: 'Field name' }, { key: 'fieldId', label: 'ID' },
    { key: 'fieldAbbreviation', label: 'Abbreviation' }, { key: 'fieldTypeName', label: 'Type' },
    { key: 'crsName', label: 'Coordinate reference system' }, { key: 'sourceName', label: 'Source' },
    { key: 'isActive', label: 'Status' }, { key: 'rowCreatedBy', label: 'Created by' },
]
const filterFields = [['rFieldTypeId', 'Field type'], ['crsId', 'Coordinate reference system']] as const
const emptyFilters = { rFieldTypeId: '', crsId: '' }

export default function Fields() {
    const { data, isError, isFetching, refetch } = useGetFieldsQuery()
    const { data: lookups, isError: lookupError, refetch: retryLookups } = useGetFieldLookupsQuery()
    const [draft, setDraft] = useState(emptyFilters)
    const [filters, setFilters] = useState(emptyFilters)
    const [action, setAction] = useState<RecordAction>()
    const [saved, setSaved] = useState(false)
    const rows = useMemo(() => (data ?? []).filter(row =>
        filterFields.every(([key]) => !filters[key] || filters[key] === String(row[key]))), [data, filters])
    const active = data?.filter(row => row.isActive === true).length ?? 0
    const filterCount = Object.values(filters).filter(Boolean).length

    function open(mode: RecordAction['mode'], row?: Record<string, unknown>) {
        setSaved(false)
        setAction(row ? { mode, id: Number(row.fieldId), name: String(row.fieldName ?? row.fieldId) }
            : { mode, id: 0, name: 'field' })
    }

    return <Stack spacing={2} sx={{ mt: 2, minWidth: 0 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
            <Box>
                <Typography variant="h4" component="h1" sx={{ fontWeight: 700, letterSpacing: '-0.035em' }}>Fields</Typography>
                {data && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {active} active &middot; {data.length - active} inactive
                </Typography>}
            </Box>
            <Button variant="contained" disableElevation startIcon={<AddIcon />} onClick={() => open('create')}>Add field</Button>
        </Stack>
        <Alert severity="info" variant="outlined" role="note">
            <AlertTitle component="h2">Field details</AlertTitle>
         A geographical area defi
        </Alert>
        {saved && <Alert severity="success" onClose={() => setSaved(false)}>Field changes saved.</Alert>}
        {isError && <Alert severity="error" action={<Button onClick={refetch}>Retry</Button>}>Unable to refresh fields.</Alert>}
        <Paper component="section" aria-label="Field filters" variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
            <Accordion disableGutters elevation={0}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 2, '& .MuiAccordionSummary-content': { alignItems: 'center', gap: 1 } }}>
                    <FilterIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle2">Filters</Typography>
                    {!!filterCount && <Chip size="small" color="primary" variant="outlined" label={filterCount + ' applied'} />}
                </AccordionSummary>
                <AccordionDetails>
                    {lookupError && <Alert severity="warning" action={<Button onClick={retryLookups}>Retry</Button>}>Unable to load filter options.</Alert>}
                    <Box component="form" onSubmit={event => { event.preventDefault(); setFilters(draft) }}
                        sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))' }, gap: 1.5 }}>
                        {filterFields.map(([key, label]) => <TextField key={key} select size="small" label={label}
                            value={draft[key]} onChange={event => setDraft(previous => ({ ...previous, [key]: event.target.value }))}>
                            <MenuItem value="">All</MenuItem>
                            {(lookups?.[key] ?? []).map(option => <MenuItem key={option.id} value={String(option.id)}>{option.label}</MenuItem>)}
                        </TextField>)}
                        <Stack direction="row" spacing={1} sx={{ gridColumn: '1 / -1', justifyContent: 'flex-end' }}>
                            <Button onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters) }}>Reset</Button>
                            <Button type="submit" variant="contained">Apply filters</Button>
                        </Stack>
                    </Box>
                </AccordionDetails>
            </Accordion>
        </Paper>
        <Paper variant="outlined" sx={{ borderRadius: 2, minWidth: 0, p: 2 }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 1 }}>
                <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 550 }}>Field records</Typography>
                {data && <Chip size="small" variant="outlined" label={rows.length} />}
                <IconButton title="Refresh fields" aria-label="Refresh fields" onClick={refetch} sx={{ ml: 'auto' }}>
                    <RefreshIcon fontSize="small" />
                </IconButton>
            </Stack>
            <OrgUnitTypeGrid rows={rows} loading={isFetching} idKey="fieldId" nameKey="fieldName" entityLabel="Fields"
                customColumns={columns} onView={row => open('view', row)} onEdit={row => open('edit', row)} onDelete={row => open('delete', row)} />
        </Paper>
        {action && <RecordEditor table="field-records" action={action} onClose={() => setAction(undefined)} onChanged={() => setSaved(true)} />}
    </Stack>
}
