'use client'

import { useEffect, type ReactNode } from 'react'
import Drawer from '@mui/joy/Drawer'
import { CssVarsProvider } from '@mui/joy/styles'
import { joyTheme } from '@/theme/theme'

export default function WellRecordDrawer({ open, onClose, onExited, children }: {
    open: boolean
    onClose: () => void
    onExited: () => void
    children: ReactNode
}) {
    // Keep the form mounted while the drawer slides out, including with reduced motion.
    useEffect(() => {
        if (open) return
        const timer = window.setTimeout(onExited, 320)
        return () => window.clearTimeout(timer)
    }, [open, onExited])

    return <CssVarsProvider theme={joyTheme}>
        <Drawer anchor="right" size="lg" variant="plain" open={open} onClose={onClose}
            sx={{ '--Drawer-horizontalSize': '760px', '--Drawer-transitionDuration': '300ms',
                '@media (prefers-reduced-motion: reduce)': { '--Drawer-transitionDuration': '0ms' } }}
            slotProps={{ content: { sx: {
                bgcolor: 'transparent', boxShadow: 'none', p: { xs: 0, sm: 2, md: 3 }, overflow: 'hidden',
            } } }}>
            {children}
        </Drawer>
    </CssVarsProvider>
}
