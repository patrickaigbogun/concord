import type { PropsWithChildren } from 'react'
import { Toaster, toast } from 'react-hot-toast'

function SuccessIcon() {
	return (
		<svg className="w-5 h-5 text-[var(--c-accent)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
			<circle cx="12" cy="12" r="9" />
			<polyline points="8.5 12.5 11 15 15.8 9.5" />
		</svg>
	)
}

function ErrorIcon() {
	return (
		<svg className="w-5 h-5 text-red-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
			<circle cx="12" cy="12" r="9" />
			<line x1="15" y1="9" x2="9" y2="15" />
			<line x1="9" y1="9" x2="15" y2="15" />
		</svg>
	)
}

function LoadingIcon() {
	return (
		<svg className="w-5 h-5 text-[var(--c-accent)] animate-spin shrink-0" viewBox="0 0 24 24" fill="none">
			<circle className="opacity-25" cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.4" />
			<path className="opacity-90" d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
		</svg>
	)
}

export function ConcordToastProvider({ children }: PropsWithChildren) {
	return (
		<>
			{children}
			<Toaster
				position="top-center"
				reverseOrder={false}
				gutter={8}
				toastOptions={{
					duration: 3200,
					style: {
						background: 'rgba(12, 24, 19, 0.88)',
						backdropFilter: 'blur(20px)',
						WebkitBackdropFilter: 'blur(20px)',
						borderRadius: '16px',
						boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
						color: 'var(--c-ink)',
						fontSize: '14px',
						fontWeight: 600,
						padding: '10px 16px',
						fontFamily: 'inherit',
					},
					success: {
						duration: 2800,
						icon: <SuccessIcon />,
					},
					error: {
						duration: 4500,
						icon: <ErrorIcon />,
					},
					loading: {
						icon: <LoadingIcon />,
					},
				}}
			/>
		</>
	)
}

export const appToast = {
	success: (message: string) => toast.success(message),
	error: (message: string) => toast.error(message),
	loading: (message: string) => toast.loading(message),
	dismiss: (id?: string) => toast.dismiss(id),
	promise: <T,>(
		promise: Promise<T>,
		msgs: { loading: string; success: string | ((val: T) => string); error: string | ((err: unknown) => string) }
	) => toast.promise(promise, msgs),
}
