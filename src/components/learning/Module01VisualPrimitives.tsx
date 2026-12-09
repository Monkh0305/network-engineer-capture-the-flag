import React from 'react';
import { Cloud, Monitor, Network, Radio, Router, Server } from 'lucide-react';

export type NetworkDeviceType='pc'|'switch'|'router'|'server'|'accessPoint'|'internet';

const deviceIcons:Record<NetworkDeviceType,React.ElementType>={
 pc:Monitor,switch:Network,router:Router,server:Server,accessPoint:Radio,internet:Cloud,
};

export const LearningVisualShell:React.FC<{children:React.ReactNode;caption?:React.ReactNode;title?:string;className?:string}>=({children,caption,title,className=''})=><div className={`learning-visual learning-visual-shell ${className}`}>
 {title&&<p className="learning-visual-kicker">{title}</p>}
 <div className="learning-visual-content">{children}</div>
 {caption&&<p className="visual-note">{caption}</p>}
</div>;

export const NetworkDevice:React.FC<{type:NetworkDeviceType;label:string;selected?:boolean;onClick?:()=>void;compact?:boolean;displayOnly?:boolean}>=({type,label,selected,onClick,compact,displayOnly})=>{
 const Icon=deviceIcons[type];
 const content=<><span className="network-device-icon"><Icon aria-hidden="true"/></span><b>{label}</b></>;
 if(displayOnly)return <div className={`network-device ${selected?'is-selected':''} ${compact?'is-compact':''}`} role="img" aria-label={`${label}${selected?' — active':''}`}>{content}</div>;
 return <button type="button" onClick={onClick} className={`network-device ${selected?'is-selected':''} ${compact?'is-compact':''}`} aria-pressed={onClick?Boolean(selected):undefined}>{content}</button>;
};
