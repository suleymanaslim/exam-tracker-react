import type { SweetAlertIcon, SweetAlertOptions, SweetAlertResult } from 'sweetalert2'

/** Loads SweetAlert2 on first use, so pages that only show an occasional message keep it out of their first load. */
export async function fireSwal(options: SweetAlertOptions): Promise<SweetAlertResult>
export async function fireSwal(title: string, text?: string, icon?: SweetAlertIcon): Promise<SweetAlertResult>
export async function fireSwal(first: SweetAlertOptions | string, text?: string, icon?: SweetAlertIcon) {
  const { default: Swal } = await import('sweetalert2')
  return typeof first === 'string' ? Swal.fire(first, text, icon) : Swal.fire(first)
}
