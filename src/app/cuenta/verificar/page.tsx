import AccountAction from '@/components/AccountAction';
export const metadata={title:'Confirmación de correo | VYRCAP',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{token?:string}>}){return <AccountAction token={(await searchParams).token??''} mode="verify"/>;}
