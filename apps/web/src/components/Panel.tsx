import type {ReactNode} from 'react';
export function Panel({title,description,actions,children}:{title:string;description?:string;actions?:ReactNode;children:ReactNode}){
 return <section className="min-w-0 overflow-hidden rounded-keic border border-keic-border bg-white"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-keic-border px-4 py-4 sm:px-5"><div className="min-w-0"><h2 className="text-base font-semibold text-keic-navy">{title}</h2>{description&&<p className="mt-1 text-xs text-keic-muted">{description}</p>}</div>{actions}</header>{children}</section>;
}
