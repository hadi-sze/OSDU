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
        const timer = window.setTimeout(onExited, 340)
        return () => window.clearTimeout(timer)
    }, [open, onExited])

    return <CssVarsProvider theme={joyTheme}>
        <Drawer anchor="right" size="lg" variant="plain" open={open} onClose={onClose}
            sx={{ '--Drawer-horizontalSize': '760px', '--Drawer-transitionDuration': '320ms',
                '@media (prefers-reduced-motion: reduce)': { '--Drawer-transitionDuration': '0ms' } }}
            slotProps={{ content: { sx: {
                bgcolor: 'transparent', boxShadow: 'none', p: { xs: 0, sm: 2, md: 3 }, overflow: 'hidden',
                // Keyframes also run when Add well mounts the drawer for the first time.
                animation: open
                    ? 'osdu-well-drawer-in 320ms cubic-bezier(.22, 1, .36, 1) both'
                    : 'osdu-well-drawer-out 240ms cubic-bezier(.4, 0, 1, 1) both',
                '@keyframes osdu-well-drawer-in': {
                    from: { transform: 'translateX(100%)', opacity: 0 },
                    to: { transform: 'translateX(0)', opacity: 1 },
                },
                '@keyframes osdu-well-drawer-out': {
                    from: { transform: 'translateX(0)', opacity: 1 },
                    to: { transform: 'translateX(100%)', opacity: 0 },
                },
                '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            } } }}>
            {children}
        </Drawer>
    </CssVarsProvider>
}
