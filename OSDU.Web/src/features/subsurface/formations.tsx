'use client'

import { useState } from 'react'
import { Alert, Box, Button, Chip, IconButton, Paper, Stack, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import RefreshIcon from '@mui/icons-material/Refresh'
import OrgUnitTypeGrid from '@/features/master-data/org-unit-type-grid'
import RecordEditor, { recordApi, type RecordAction } from '@/features/master-data/record-editor'

const columns = [
    { key: 'formationName', label: 'Formation' }, { key: 'formationId', label: 'ID' },
    { key: 'shortName', label: 'Short name' }, { key: 'longName', label: 'Long name' },
    { key: 'isActive', label: 'Status' }, { key: 'testBit', label: 'Test bit' },
    { key: 'attrSmallint', label: 'Small integer' }, { key: 'attrInt', label: 'Integer' },
    { key: 'attrBigint', label: 'Big integer' }, { key: 'rowCreatedBy', label: 'Created by' },
    { key: 'rowCreatedDate', label: 'Created date' }, { key: 'rowChangedBy', label: 'Changed by' },
    { key: 'rowChangedDate', label: 'Changed date' },
]

export default function Formations() {
    const { data, isError, isFetching, refetch } = recordApi.useRecordListQuery('formations')
    const [action, setAction] = useState<RecordAction>()
    const [saved, setSaved] = useState(false)
    const rows = data?.rows ?? []
    const active = rows.filter(row => row.isActive).length
    function open(mode: RecordAction['mode'], row?: Record<string, unknown>) {
        setSaved(false)
        setAction(row ? { mode, id: Number(row.formationId), name: String(row.formationName) }
            : { mode, id: 0, name: 'formation' })
    }

    return <Stack spacing={2} sx={{ mt: 2, minWidth: 0 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
            <Box>
                <Typography component="h1" variant="h4" sx={{ fontWeight: 700 }}>Formations</Typography>
                {data && <Typography variant="body2" color="text.secondary">{active} active · {rows.length - active} inactive</Typography>}
            </Box>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => open('create')}>Add formation</Button>
        </Stack>
        {saved && <Alert severity="success" onClose={() => setSaved(false)}>Formation changes saved.</Alert>}
        {isError && <Alert severity="error" action={<Button onClick={refetch}>Retry</Button>}>Unable to load formations.</Alert>}
        <Paper variant="outlined" sx={{ borderRadius: 2, p: 2, minWidth: 0 }}>
            <Stack direction="row" sx={{ gap: 1, alignItems: 'center', mb: 1 }}>
                <Typography variant="subtitle1" component="h2">Formation records</Typography>
                {data && <Chip size="small" variant="outlined" label={rows.length} />}
                <IconButton aria-label="Refresh formations" onClick={refetch} sx={{ ml: 'auto' }}><RefreshIcon /></IconButton>
            </Stack>
            <OrgUnitTypeGrid rows={rows} loading={isFetching} customColumns={columns} entityLabel="Formations"
                idKey="formationId" nameKey="formationName" onView={row => open('view', row)}
                onEdit={row => open('edit', row)} onDelete={row => open('delete', row)} />
        </Paper>
        {action && <RecordEditor table="formations" action={action} onChanged={() => setSaved(true)} onClose={() => setAction(undefined)} />}
    </Stack>
}
