import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Cable,
  Check,
  CirclePause,
  CirclePlay,
  Lightbulb,
  Network,
  Play,
  PowerOff,
  Radio,
  RefreshCw,
  RotateCcw,
  StepForward,
  Unplug,
  Wifi,
} from 'lucide-react';
import { LearningVisualShell, NetworkDevice, type NetworkDeviceType } from './Module01VisualPrimitives';
import './Module01.css';

type Language = 'th' | 'en';
type Props = { index: number; language: Language };
type TabId = string;

const tr = (language: Language, th: string, en: string) => (language === 'th' ? th : en);
const A = ['W/G', 'G', 'W/O', 'BL', 'W/BL', 'O', 'W/BR', 'BR'];
const B = ['W/O', 'O', 'W/G', 'BL', 'W/BL', 'G', 'W/BR', 'BR'];
const pairs = ['3', '3', '2', '1', '1', '2', '4', '4'];
const signalPins = [0, 1, 2, 5];
const wireColors: Record<string, string> = {
  'W/G': 'linear-gradient(90deg,#fff 50%,#22c55e 50%)',
  G: '#22c55e',
  'W/O': 'linear-gradient(90deg,#fff 50%,#f97316 50%)',
  O: '#f97316',
  BL: '#3b82f6',
  'W/BL': 'linear-gradient(90deg,#fff 50%,#3b82f6 50%)',
  'W/BR': 'linear-gradient(90deg,#fff 50%,#92400e 50%)',
  BR: '#92400e',
};
const wireNames: Record<string, { th: string; en: string }> = {
  'W/G': { th: 'ขาว/เขียว', en: 'White/Green' },
  G: { th: 'เขียว', en: 'Green' },
  'W/O': { th: 'ขาว/ส้ม', en: 'White/Orange' },
  O: { th: 'ส้ม', en: 'Orange' },
  BL: { th: 'น้ำเงิน', en: 'Blue' },
  'W/BL': { th: 'ขาว/น้ำเงิน', en: 'White/Blue' },
  'W/BR': { th: 'ขาว/น้ำตาล', en: 'White/Brown' },
  BR: { th: 'น้ำตาล', en: 'Brown' },
};

function useSequence(lastStep: number, hopMs = 560) {
  const reduce = Boolean(useReducedMotion());
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return undefined;
    if (reduce) {
      setStep(lastStep);
      setRunning(false);
      return undefined;
    }
    if (step >= lastStep) {
      setRunning(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setStep((value) => value + 1), hopMs);
    return () => window.clearTimeout(timer);
  }, [hopMs, lastStep, reduce, running, step]);

  return {
    step,
    setStep,
    running,
    reduce,
    play: () => {
      setStep((value) => (value >= lastStep ? 0 : value));
      setRunning(true);
    },
    pause: () => setRunning(false),
    advance: () => {
      setRunning(false);
      setStep((value) => (value >= lastStep ? 0 : value + 1));
    },
    replay: () => {
      setStep(0);
      setRunning(true);
    },
    reset: () => {
      setRunning(false);
      setStep(0);
    },
  };
}

const Control: React.FC<{
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  label?: string;
  role?: 'tab';
  controls?: string;
}> = ({ children, onClick, active = false, label, role, controls }) => (
  <motion.button
    type="button"
    whileTap={{ scale: 0.97 }}
    onClick={onClick}
    aria-label={label}
    aria-controls={controls}
    aria-pressed={role ? undefined : active}
    aria-selected={role ? active : undefined}
    role={role}
    className={`module01-control ${active ? 'is-selected' : ''}`}
  >
    {children}
  </motion.button>
);

const TabList: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="visual-tabs" role="tablist" aria-label={label}>{children}</div>
);

const Link: React.FC<{
  active?: boolean;
  packet?: boolean;
  reverse?: boolean;
  delay?: number;
  reduce?: boolean;
  focused?: boolean;
  badge?: string;
}> = ({ active = true, packet = false, reverse = false, delay = 0, reduce = false, focused = false, badge }) => (
  <span className={`network-link module01-animated-link ${active ? '' : 'is-down'} ${focused ? 'is-focused' : ''}`} aria-hidden="true">
    {badge && <small className="module01-link-badge">{badge}</small>}
    {packet && (reduce
      ? <i className="is-static" />
      : <motion.i
          initial={{ left: reverse ? '92%' : '4%' }}
          animate={{ left: reverse ? '4%' : '92%' }}
          transition={{ duration: 0.56, delay, ease: 'easeInOut' }}
        />)}
  </span>
);

const WireMap: React.FC<{
  pins: string[];
  title: string;
  selected?: number;
  onPin?: (index: number) => void;
  highlightPins?: number[];
  compact?: boolean;
}> = ({ pins, title, selected, onPin, highlightPins = [], compact = false }) => (
  <div className={`wire-map ${compact ? 'is-compact' : ''}`}>
    <b>{title}</b>
    <div role="group" aria-label={title}>
      {pins.map((pin, index) => (
        <button
          type="button"
          key={`${title}-${index}`}
          onClick={() => onPin?.(index)}
          className={`${selected === index ? 'is-selected' : ''} ${highlightPins.includes(index) ? 'is-signal-pin' : ''}`}
          aria-label={`Pin ${index + 1}, ${wireNames[pin].en}, pair ${pairs[index]}`}
        >
          <i style={{ background: wireColors[pin] }} aria-hidden="true" />
          <strong>{index + 1}</strong>
          <small>{pin}</small>
        </button>
      ))}
    </div>
  </div>
);

function NetworkConcepts({ language }: Pick<Props, 'language'>) {
  const sequence = useSequence(6);
  const devices: Array<{ id: string; type: NetworkDeviceType; label: string; sub: string; detail: string }> = [
    { id: 'pc', type: 'pc', label: 'PC-A', sub: '192.168.1.10', detail: tr(language, 'Role: End Device · NIC รับและส่ง User Data', 'Role: End Device · its NIC sends and receives user data') },
    { id: 'sw1', type: 'switch', label: 'SW1', sub: 'LAN SWITCH', detail: tr(language, 'Role: LAN Switching · ส่งต่อ Ethernet Frame ด้วยแนวคิด MAC', 'Role: LAN switching · forwards Ethernet frames using the MAC concept') },
    { id: 'r1', type: 'router', label: 'R1', sub: 'GATEWAY', detail: tr(language, 'Role: เชื่อม IP Network · เป็นแนวคิดของ Gateway', 'Role: connects IP networks · represents the gateway concept') },
    { id: 'wan', type: 'internet', label: 'WAN', sub: 'INTER-NETWORK', detail: tr(language, 'เส้นทางระหว่างเครือข่ายในภาพตัวอย่าง ไม่ใช่ Topology จาก PDF', 'Conceptual inter-network path, not a topology copied from the PDFs') },
    { id: 'r2', type: 'router', label: 'R2', sub: 'REMOTE EDGE', detail: tr(language, 'Router ฝั่งปลายทางในภาพตัวอย่าง', 'Destination-side router in the learning example') },
    { id: 'sw2', type: 'switch', label: 'SW2', sub: 'REMOTE LAN', detail: tr(language, 'Switch ที่เชื่อม Server เข้ากับ LAN ปลายทางในภาพตัวอย่าง', 'Switch attaching the server to the destination LAN in the example') },
    { id: 'server', type: 'server', label: 'SERVER', sub: '192.168.2.10', detail: tr(language, 'Role: Destination / Service endpoint', 'Role: destination / service endpoint') },
  ];
  const stepLabels = language === 'th'
    ? ['PC-A เป็นจุดเริ่มต้น', 'ข้อมูลถึง SW1', 'ข้อมูลถึง R1', 'ข้อมูลข้าม WAN', 'ข้อมูลถึง R2', 'ข้อมูลถึง SW2', 'ข้อมูลถึง Server']
    : ['PC-A is selected as the source', 'Traffic reaches SW1', 'Traffic reaches R1', 'Traffic crosses the WAN', 'Traffic reaches R2', 'Traffic reaches SW2', 'Traffic reaches the server'];

  return (
    <LearningVisualShell
      title={tr(language, 'เส้นทาง Traffic แบบโต้ตอบ', 'INTERACTIVE TRAFFIC FLOW')}
      caption={tr(language, 'ภาพนี้เป็นแบบจำลองเพื่อการเรียนรู้ ไม่ใช่ Topology จากเอกสาร', 'Conceptual learning visualization—not a topology from the source documents.')}
    >
      <div className="module01-traffic-topology" aria-label={tr(language, 'เส้นทางจาก PC-A ไป Server', 'Path from PC-A to the server')}>
        {devices.map((device, index) => (
          <React.Fragment key={device.id}>
            <motion.div animate={{ opacity: index <= sequence.step ? 1 : 0.5, scale: index === sequence.step ? 1.025 : 1 }} transition={{ duration: sequence.reduce ? 0 : 0.25 }}>
              <NetworkDevice
                type={device.type}
                label={device.label}
                selected={index === sequence.step}
                onClick={() => { sequence.pause(); sequence.setStep(index); }}
              />
              <small>{device.sub}</small>
            </motion.div>
            {index < devices.length - 1 && (
              <Link
                active={index < sequence.step}
                packet={sequence.running && index === sequence.step - 1}
                reduce={sequence.reduce}
              />
            )}
          </React.Fragment>
        ))}
      </div>
      <div className="module01-inspector" aria-live="polite">
        <div>
          <span>STEP {sequence.step + 1} / 7 · {devices[sequence.step].label}</span>
          <strong>{stepLabels[sequence.step]}</strong>
          <p>{devices[sequence.step].detail}</p>
        </div>
        <div className="module01-controls" aria-label={tr(language, 'ตัวควบคุม Traffic', 'Traffic controls')}>
          <Control onClick={sequence.play} label={tr(language, 'เล่น Traffic', 'Play traffic')}><CirclePlay />{tr(language, 'เล่น', 'Play')}</Control>
          <Control onClick={sequence.pause} label={tr(language, 'หยุด Traffic ชั่วคราว', 'Pause traffic')} active={sequence.running}><CirclePause />{tr(language, 'หยุด', 'Pause')}</Control>
          <Control onClick={sequence.advance} label={tr(language, 'ไปทีละขั้น', 'Advance one step')}><StepForward />{tr(language, 'ทีละขั้น', 'Step')}</Control>
          <Control onClick={sequence.replay} label={tr(language, 'เล่นใหม่', 'Replay traffic')}><RotateCcw />{tr(language, 'เล่นใหม่', 'Replay')}</Control>
          <Control onClick={sequence.reset} label={tr(language, 'รีเซ็ต', 'Reset traffic')}><RefreshCw />{tr(language, 'รีเซ็ต', 'Reset')}</Control>
        </div>
      </div>
    </LearningVisualShell>
  );
}

type DeviceId = 'pc' | 'switch' | 'router' | 'ap';

function DeviceExplorer({ language }: Pick<Props, 'language'>) {
  const [selected, setSelected] = useState<DeviceId>('switch');
  const [mode, setMode] = useState<'same-lan' | 'different-network'>('same-lan');
  const [runKey, setRunKey] = useState(1);
  const reduce = Boolean(useReducedMotion());
  const devices: Record<DeviceId, {
    type: NetworkDeviceType;
    label: string;
    role: string;
    placement: string;
    interfaces: string;
    data: string;
    misunderstanding: string;
    example: string;
  }> = {
    pc: { type: 'pc', label: 'End Device', role: tr(language, 'สร้างหรือรับข้อมูลของผู้ใช้', 'Creates or receives user data'), placement: tr(language, 'ขอบเครือข่าย', 'Network edge'), interfaces: 'Ethernet NIC · Wireless NIC', data: 'User data · IP/MAC', misunderstanding: tr(language, 'มี NIC ไม่ได้แปลว่าเชื่อมต่อสำเร็จ', 'Having a NIC does not guarantee connectivity'), example: 'PC-A → SW1' },
    switch: { type: 'switch', label: 'Switch', role: tr(language, 'เชื่อมจุดต่อ Ethernet ภายใน LAN', 'Connects Ethernet attachment points in a LAN'), placement: tr(language, 'จุดรวมสายของ LAN', 'LAN access point'), interfaces: 'FastEthernet · GigabitEthernet', data: 'Ethernet frame · MAC concept', misunderstanding: tr(language, 'Switch ไม่ใช่ Router โดยอัตโนมัติ', 'A switch is not automatically a router'), example: 'PC-A → SW1 → PC-B' },
    router: { type: 'router', label: 'Router', role: tr(language, 'เชื่อมเครือข่าย IP ที่แยกจากกัน', 'Connects separate IP networks'), placement: tr(language, 'ขอบเขตระหว่างเครือข่าย', 'Between networks'), interfaces: 'LAN interface · WAN interface', data: 'IP packet · Gateway concept', misunderstanding: tr(language, 'Router ไม่ใช่เพียงจุดรวมสายหลายพอร์ต', 'A router is not merely a multiport cable hub'), example: 'LAN → R1 → Remote Network' },
    ap: { type: 'accessPoint', label: 'Access Point', role: tr(language, 'ให้อุปกรณ์ไร้สายเข้าสู่ LAN', 'Provides wireless entry to a LAN'), placement: tr(language, 'พื้นที่ให้บริการไร้สาย', 'Wireless coverage area'), interfaces: 'Wireless radio · Ethernet', data: 'Wireless link · SSID', misunderstanding: tr(language, 'SSID ไม่ได้ยืนยันว่าเข้าถึงปลายทางได้', 'Seeing an SSID does not prove destination reachability'), example: 'Laptop → AP → LAN' },
  };
  const item = devices[selected];
  const chooseMode = (value: typeof mode) => { setMode(value); setRunKey((key) => key + 1); };

  return (
    <LearningVisualShell title={tr(language, 'สำรวจอุปกรณ์และเส้นทาง', 'DEVICE & TRAFFIC EXPLORER')}>
      <TabList label={tr(language, 'เลือกชนิดอุปกรณ์', 'Select a device type')}>
        {(Object.keys(devices) as DeviceId[]).map((id) => (
          <Control key={id} role="tab" active={selected === id} onClick={() => setSelected(id)} controls="module01-device-panel">
            {devices[id].label}
          </Control>
        ))}
      </TabList>
      <div id="module01-device-panel" role="tabpanel" className="module01-device-explorer-panel">
        <NetworkDevice type={item.type} label={item.label} selected displayOnly />
        <AnimatePresence mode="wait">
          <motion.dl key={selected} className="device-detail module01-device-detail" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.25 }}>
            <div><dt>{tr(language, 'หน้าที่', 'Role')}</dt><dd>{item.role}</dd></div>
            <div><dt>{tr(language, 'ตำแหน่งทั่วไป', 'Typical placement')}</dt><dd>{item.placement}</dd></div>
            <div><dt>{tr(language, 'ตัวอย่าง Interface', 'Interface examples')}</dt><dd className="technical-value">{item.interfaces}</dd></div>
            <div><dt>{tr(language, 'แนวคิดหน่วยข้อมูล', 'Data-unit concept')}</dt><dd>{item.data}</dd></div>
            <div><dt>{tr(language, 'จุดที่มักเข้าใจผิด', 'Common misunderstanding')}</dt><dd>{item.misunderstanding}</dd></div>
            <div><dt>{tr(language, 'ตัวอย่าง Topology', 'Topology example')}</dt><dd className="technical-value">{item.example}</dd></div>
          </motion.dl>
        </AnimatePresence>
      </div>
      <div className="module01-traffic-example">
        <TabList label={tr(language, 'เลือกเส้นทาง Traffic', 'Select traffic path')}>
          <Control role="tab" active={mode === 'same-lan'} onClick={() => chooseMode('same-lan')}>{tr(language, 'ภายใน LAN', 'Same LAN')}</Control>
          <Control role="tab" active={mode === 'different-network'} onClick={() => chooseMode('different-network')}>{tr(language, 'ต่างเครือข่าย', 'Different Network')}</Control>
        </TabList>
        <div aria-label={mode === 'same-lan' ? 'PC-A to SW1 to PC-B' : 'PC-A to SW1 to R1 to remote network'}>
          <NetworkDevice type="pc" label="PC-A" displayOnly />
          <Link key={`${runKey}-a`} packet reduce={reduce} />
          <NetworkDevice type="switch" label="SW1" selected displayOnly />
          <Link key={`${runKey}-b`} packet delay={0.5} reduce={reduce} />
          {mode === 'different-network' && <><NetworkDevice type="router" label="R1" selected displayOnly /><Link key={`${runKey}-c`} packet delay={1} reduce={reduce} /></>}
          <NetworkDevice type={mode === 'same-lan' ? 'pc' : 'internet'} label={mode === 'same-lan' ? 'PC-B' : 'REMOTE'} displayOnly />
        </div>
        <Control onClick={() => setRunKey((key) => key + 1)} label={tr(language, 'ส่ง Traffic อีกครั้ง', 'Send traffic again')}><Play />{tr(language, 'ส่งข้อมูล', 'Send Traffic')}</Control>
      </div>
    </LearningVisualShell>
  );
}

type PortId = 'fa01' | 'fa02' | 'fa03' | 'fa04' | 'g01' | 'g02';

function PortExplorer({ language }: Pick<Props, 'language'>) {
  const [selected, setSelected] = useState<PortId>('fa01');
  const ports: Record<PortId, { id: string; type: string; status: 'UP' | 'DOWN'; device: string; role: string; target?: NetworkDeviceType }> = {
    fa01: { id: 'Fa0/1', type: 'FastEthernet', status: 'UP', device: 'PC-A', role: tr(language, 'พอร์ตตัวอย่างสำหรับ End Device', 'Example end-device access port'), target: 'pc' },
    fa02: { id: 'Fa0/2', type: 'FastEthernet', status: 'DOWN', device: tr(language, 'ไม่มีอุปกรณ์', 'No device'), role: tr(language, 'พอร์ตว่างในตัวอย่าง', 'Unused example port') },
    fa03: { id: 'Fa0/3', type: 'FastEthernet', status: 'DOWN', device: tr(language, 'ไม่มีอุปกรณ์', 'No device'), role: tr(language, 'พอร์ตว่างในตัวอย่าง', 'Unused example port') },
    fa04: { id: 'Fa0/4', type: 'FastEthernet', status: 'DOWN', device: tr(language, 'ไม่มีอุปกรณ์', 'No device'), role: tr(language, 'พอร์ตว่างในตัวอย่าง', 'Unused example port') },
    g01: { id: 'G0/1', type: 'GigabitEthernet', status: 'UP', device: 'R1', role: tr(language, 'Uplink ไปยัง Router ในตัวอย่าง', 'Example uplink to a router'), target: 'router' },
    g02: { id: 'G0/2', type: 'GigabitEthernet', status: 'DOWN', device: tr(language, 'ไม่มีอุปกรณ์', 'No device'), role: tr(language, 'Uplink สำรองที่ไม่ได้ใช้', 'Unused example uplink') },
  };
  const port = ports[selected];

  return (
    <LearningVisualShell
      title={tr(language, 'สำรวจพอร์ต SW1', 'SW1 PORT EXPLORER')}
      caption={tr(language, 'ชื่อพอร์ต สถานะ และอุปกรณ์ในภาพเป็นตัวอย่างเพื่อการเรียนรู้ ไม่ใช่ผลคำสั่งจาก NIC PDF', 'Port names, states, and attached devices are educational examples—not command output from the NIC PDF.')}
    >
      <div className="port-explorer">
        <div className="switch-face">
          <div className="module01-switch-label"><Network aria-hidden="true" /><b>SW1</b><span>{port.status}</span></div>
          <div role="group" aria-label={tr(language, 'พอร์ตของ SW1', 'SW1 ports')}>
            {(Object.keys(ports) as PortId[]).map((id) => {
              const value = ports[id];
              return (
                <button
                  type="button"
                  key={id}
                  onClick={() => setSelected(id)}
                  aria-pressed={selected === id}
                  aria-label={`${value.id}, ${value.status}`}
                  className={`${selected === id ? 'is-selected' : ''} ${value.status === 'UP' ? 'port-up' : 'port-down'}`}
                >
                  <i aria-hidden="true" />
                  <span>{value.id}</span>
                  <small>{value.status}</small>
                </button>
              );
            })}
          </div>
          <motion.span layout className={`module01-port-cable ${port.status === 'UP' ? 'is-up' : 'is-down'}`} aria-hidden="true" />
        </div>
        <div className="module01-port-target">
          {port.target
            ? <><Link active /><NetworkDevice type={port.target} label={port.device} selected displayOnly /></>
            : <div className="module01-empty-port"><Unplug aria-hidden="true" /><b>DOWN</b><span>{tr(language, 'ไม่พบอุปกรณ์ที่ต่ออยู่', 'No attached device')}</span></div>}
        </div>
        <AnimatePresence mode="wait">
          <motion.dl key={selected} className="device-detail module01-port-detail" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
            <div><dt>Port</dt><dd className="technical-value">{port.id}</dd></div>
            <div><dt>Type</dt><dd>{port.type}</dd></div>
            <div><dt>Status</dt><dd className={port.status === 'UP' ? 'status-up' : 'status-down'}>● {port.status}</dd></div>
            <div><dt>{tr(language, 'อุปกรณ์ที่เชื่อมต่อ', 'Connected Device')}</dt><dd>{port.device}</dd></div>
            <div><dt>{tr(language, 'บทบาท', 'Role')}</dt><dd>{port.role}</dd></div>
          </motion.dl>
        </AnimatePresence>
      </div>
    </LearningVisualShell>
  );
}

type MediaId = 'copper' | 'fiber' | 'wireless';

function MediaStage({ type, language, replayKey }: { type: MediaId; language: Language; replayKey: number }) {
  const reduce = Boolean(useReducedMotion());
  if (type === 'copper') {
    return (
      <motion.div key={`${type}-${replayKey}`} className="module01-media-stage is-copper" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="img" aria-label={tr(language, 'ภาพคู่สายบิดเกลียวและ Pulse ไฟฟ้า', 'Twisted-pair illustration with an electrical pulse')}>
        <Cable aria-hidden="true" />
        <svg viewBox="0 0 420 100"><title>{tr(language, 'คู่สายบิดเกลียว', 'Twisted-pair conductors')}</title><path d="M20 35 C65 5 100 65 145 35 S225 65 270 35 S350 65 400 35" /><path d="M20 65 C65 95 100 35 145 65 S225 35 270 65 S350 35 400 65" /><motion.circle r="8" cy="35" initial={reduce ? false : { cx: 24 }} animate={{ cx: 396 }} transition={{ duration: reduce ? 0 : 1.25, ease: 'easeInOut' }} /></svg>
        <div><b>{tr(language, 'สัญญาณไฟฟ้าผ่านคู่สายบิดเกลียว', 'Electrical signal through twisted pairs')}</b><p>{tr(language, 'ตรวจหัวต่อ ลำดับตัวนำ และ Wire Map', 'Inspect termination, conductor order, and wire map.')}</p></div>
      </motion.div>
    );
  }
  if (type === 'fiber') {
    return (
      <motion.div key={`${type}-${replayKey}`} className="module01-media-stage is-fiber" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="img" aria-label={tr(language, 'ภาพเส้นใยและ Pulse แสง', 'Fiber strand with a light pulse')}>
        <Network aria-hidden="true" />
        <svg viewBox="0 0 420 100"><title>{tr(language, 'เส้นใยนำแสงเชิงแนวคิด', 'Conceptual optical strand')}</title><path d="M20 50H400" /><path d="M20 38H400M20 62H400" /><motion.circle r="10" cy="50" initial={reduce ? false : { cx: 24 }} animate={{ cx: 396 }} transition={{ duration: reduce ? 0 : 1, ease: 'easeInOut' }} /></svg>
        <div><b>{tr(language, 'Pulse แสงในภาพเชิงแนวคิด', 'Conceptual light pulse')}</b><p>{tr(language, 'เอกสารจำแนก Fiber แต่ไม่ได้ระบุระยะหรือความเร็ว', 'The source classifies fiber but gives no distance or speed value.')}</p></div>
      </motion.div>
    );
  }
  return (
    <motion.div key={`${type}-${replayKey}`} className="module01-media-stage is-wireless" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="img" aria-label={tr(language, 'อุปกรณ์และคลื่นวิทยุ', 'Device and radio-wave illustration')}>
      <NetworkDevice type="pc" label="CLIENT" displayOnly />
      <div className="module01-radio-waves" aria-hidden="true">
        {[0, 1, 2].map((value) => <motion.i key={value} initial={reduce ? false : { opacity: 0.15, scale: 0.75 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: reduce ? 0 : 0.35, delay: reduce ? 0 : value * 0.2 }} />)}
      </div>
      <NetworkDevice type="accessPoint" label="AP" selected displayOnly />
      <div><b>{tr(language, 'คลื่นวิทยุระหว่าง Client และ Access Point', 'Radio link between client and access point')}</b><p>{tr(language, 'ตรวจ Adapter, SSID, Security และสถานะ', 'Inspect adapter, SSID, security, and state.')}</p></div>
    </motion.div>
  );
}

function MediaExplorer({ language }: Pick<Props, 'language'>) {
  const [selected, setSelected] = useState<MediaId>('copper');
  const [replayKey, setReplayKey] = useState(1);
  const media: Record<MediaId, { icon: React.ElementType; label: string }> = {
    copper: { icon: Cable, label: 'Copper' },
    fiber: { icon: Network, label: 'Fiber Optic' },
    wireless: { icon: Wifi, label: 'Wireless' },
  };
  return (
    <LearningVisualShell
      title={tr(language, 'เปรียบเทียบสื่อกลาง', 'NETWORK MEDIA EXPLORER')}
      caption={tr(language, 'ภาพนี้เป็นแบบจำลองเพื่อการเรียนรู้', 'Conceptual learning visualization')}
    >
      <TabList label={tr(language, 'เลือกสื่อกลาง', 'Select network medium')}>
        {(Object.keys(media) as MediaId[]).map((id) => {
          const Icon = media[id].icon;
          return <Control key={id} role="tab" active={selected === id} onClick={() => { setSelected(id); setReplayKey((value) => value + 1); }}><Icon />{media[id].label}</Control>;
        })}
      </TabList>
      <div role="tabpanel"><MediaStage type={selected} language={language} replayKey={replayKey} /></div>
      <Control onClick={() => setReplayKey((value) => value + 1)} label={tr(language, 'แสดงสัญญาณอีกครั้ง', 'Replay signal')}><Play />{tr(language, 'แสดงสัญญาณ', 'Show Signal')}</Control>
    </LearningVisualShell>
  );
}

function Termination({ language }: Pick<Props, 'language'>) {
  const [selectedPin, setSelectedPin] = useState(0);
  const [step, setStep] = useState(0);
  const reduce = Boolean(useReducedMotion());
  const steps = language === 'th'
    ? ['เตรียมสาย', 'ปอก Jacket', 'จัดลำดับสาย', 'ตัดปลายให้เสมอ', 'สอดตัวนำ', 'Crimp', 'ตรวจ / Wire Map']
    : ['Prepare cable', 'Strip jacket', 'Arrange wires', 'Trim evenly', 'Insert conductors', 'Crimp', 'Inspect / wire map'];
  const selectedWire = B[selectedPin];
  const inserted = step >= 4;

  return (
    <LearningVisualShell
      title={tr(language, 'การเข้าหัว 8P8C ทีละขั้น', 'STEP-BY-STEP 8P8C TERMINATION')}
      caption={tr(language, 'ขั้นตอนย่อจาก Lab - Building an Ethernet Crossover Cable.pdf หน้า 6–7', 'Procedure summarized from Lab - Building an Ethernet Crossover Cable.pdf, pages 6–7.')}
    >
      <div className="module01-rj45-workbench">
        <svg viewBox="0 0 640 270" role="img" aria-labelledby="rj45-title rj45-desc">
          <title id="rj45-title">8P8C connector and eight conductors</title>
          <desc id="rj45-desc">{tr(language, 'เลือกตัวนำเพื่อดูหมายเลขขา สี และคู่สาย', 'Select a conductor to inspect its pin, color, and pair.')}</desc>
          <rect className="module01-cable-jacket" x="8" y="38" width={step >= 1 ? 120 : 285} height="194" rx="20" />
          <rect className="module01-plug-body" x="365" y="25" width="258" height="220" rx="24" />
          <path className="module01-plug-latch" d="M445 245h100l-18 20h-64z" />
          {B.map((wire, index) => {
            const y = 54 + index * 23;
            return (
              <g
                key={wire}
                className={`module01-rj45-pin ${selectedPin === index ? 'is-selected' : ''}`}
                role="button"
                tabIndex={0}
                aria-label={`Pin ${index + 1}, ${wireNames[wire].en}, pair ${pairs[index]}`}
                onClick={() => setSelectedPin(index)}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedPin(index); } }}
              >
                <motion.line
                  x1="75"
                  y1={y}
                  x2="580"
                  y2={y}
                  stroke={wire.includes('/') ? '#f8fafc' : wireColors[wire]}
                  strokeWidth={selectedPin === index ? 13 : 9}
                  animate={{ pathLength: inserted ? 1 : 0.55 }}
                  transition={{ duration: reduce ? 0 : 0.55, ease: 'easeInOut' }}
                />
                {wire.includes('/') && <motion.line x1="75" y1={y} x2="580" y2={y} stroke={wire.endsWith('G') ? '#22c55e' : wire.endsWith('O') ? '#f97316' : wire.endsWith('BL') ? '#3b82f6' : '#92400e'} strokeWidth="3" animate={{ pathLength: inserted ? 1 : 0.55 }} transition={{ duration: reduce ? 0 : 0.55 }} />}
                <rect className="module01-pin-contact" x="566" y={y - 8} width="30" height="16" rx="3" />
                <rect className="module01-pin-hitbox" x="54" y={y - 10} width="550" height="20" />
                <text x="610" y={y + 5}>{index + 1}</text>
              </g>
            );
          })}
        </svg>
        <div className="module01-pin-inspector" aria-live="polite">
          <span style={{ background: wireColors[selectedWire] }} aria-hidden="true" />
          <div><small>PIN</small><b>{selectedPin + 1}</b></div>
          <div><small>{tr(language, 'สี', 'COLOR')}</small><b>{wireNames[selectedWire][language]}</b></div>
          <div><small>{tr(language, 'คู่สาย', 'PAIR')}</small><b>{pairs[selectedPin]}</b></div>
        </div>
      </div>
      <div className="module01-termination-steps" role="list" aria-label={tr(language, 'ขั้นตอนการเข้าหัวสาย', 'Termination steps')}>
        {steps.map((item, index) => (
          <button type="button" role="listitem" key={item} onClick={() => setStep(index)} aria-current={step === index ? 'step' : undefined} className={step === index ? 'is-selected' : ''}>
            <span>{index + 1}</span>{item}
          </button>
        ))}
      </div>
      <div className="module01-controls">
        <Control onClick={() => setStep((value) => Math.min(steps.length - 1, value + 1))}><StepForward />{tr(language, 'ขั้นถัดไป', 'Next Step')}</Control>
        <Control onClick={() => setStep(0)}><RotateCcw />{tr(language, 'เล่นใหม่', 'Replay')}</Control>
      </div>
    </LearningVisualShell>
  );
}

function CableComparison({ language }: Pick<Props, 'language'>) {
  const [type, setType] = useState<'straight' | 'crossover'>('straight');
  const [showMapping, setShowMapping] = useState(true);
  const [selectedPin, setSelectedPin] = useState(0);
  const reduce = Boolean(useReducedMotion());
  const left = type === 'straight' ? B : A;
  const targets = type === 'straight' ? [0, 1, 2, 3, 4, 5, 6, 7] : [2, 5, 0, 3, 4, 1, 6, 7];
  const lineColors = ['#22c55e', '#22c55e', '#f97316', '#3b82f6', '#3b82f6', '#f97316', '#92400e', '#92400e'];

  return (
    <LearningVisualShell title={tr(language, 'ติดตามคู่สายจากปลาย A ไป B', 'CABLE PAIR MAPPING')}>
      <TabList label={tr(language, 'เลือกชนิดสาย', 'Select cable type')}>
        <Control role="tab" active={type === 'straight'} onClick={() => setType('straight')}>Straight-through</Control>
        <Control role="tab" active={type === 'crossover'} onClick={() => setType('crossover')}>Crossover</Control>
      </TabList>
      <div className="module01-cable-map">
        <WireMap pins={left} title={`END A · ${type === 'straight' ? 'T568B' : 'T568A'}`} selected={selectedPin} onPin={setSelectedPin} highlightPins={signalPins} />
        <svg viewBox="0 0 260 160" role="img" aria-label={tr(language, 'แผนผังคู่สายระหว่างปลาย A และ B', 'Wire mapping between cable ends')}>
          {targets.map((target, index) => (
            <motion.path
              key={`${type}-${index}`}
              d={`M5 ${12 + index * 19} C90 ${12 + index * 19},170 ${12 + target * 19},255 ${12 + target * 19}`}
              fill="none"
              stroke={lineColors[index]}
              strokeWidth={signalPins.includes(index) ? 4 : 2}
              initial={reduce || !showMapping ? false : { pathLength: 0, opacity: 0.25 }}
              animate={{ pathLength: showMapping ? 1 : 0, opacity: showMapping ? (signalPins.includes(index) ? 1 : 0.38) : 0.08 }}
              transition={{ duration: reduce ? 0 : 0.65, delay: reduce ? 0 : index * 0.04 }}
            />
          ))}
        </svg>
        <WireMap pins={B} title="END B · T568B" highlightPins={signalPins} />
      </div>
      <div className="module01-map-explanation" aria-live="polite">
        <b>{type === 'straight' ? 'B–B · STRAIGHT-THROUGH' : 'A–B · CROSSOVER'}</b>
        <p>{type === 'straight'
          ? tr(language, 'มาตรฐานเดียวกันทั้งสองปลาย: เส้นทางขาตรงกัน', 'Same standard at both ends: pin paths remain straight.')
          : tr(language, 'ขา 1, 2, 3 และ 6 แสดงคู่ส่ง/รับที่ไขว้กันใน 10/100 Ethernet', 'Pins 1, 2, 3, and 6 show the crossed 10/100 Ethernet transmit/receive pairs.')}</p>
      </div>
      <Control onClick={() => setShowMapping((value) => !value)} active={showMapping} label={tr(language, 'สลับการแสดงเส้นทางคู่สาย', 'Toggle pair mapping')}>
        <Play />{showMapping ? tr(language, 'ซ่อนเส้นทางคู่สาย', 'Hide Pair Mapping') : tr(language, 'แสดงเส้นทางคู่สาย', 'Show Pair Mapping')}
      </Control>
    </LearningVisualShell>
  );
}

function PinStandards({ language }: Pick<Props, 'language'>) {
  const [mode, setMode] = useState<'a' | 'b' | 'compare'>('compare');
  const [selectedPin, setSelectedPin] = useState(0);
  const visiblePins = mode === 'a' ? A : B;
  const selectedWire = visiblePins[selectedPin];
  return (
    <LearningVisualShell title={tr(language, 'มาตรฐานสี T568A และ T568B', 'T568A / T568B PIN STANDARD')}>
      <TabList label={tr(language, 'เลือกมาตรฐานหรือโหมดเปรียบเทียบ', 'Select standard or compare mode')}>
        <Control role="tab" active={mode === 'a'} onClick={() => setMode('a')}>T568A</Control>
        <Control role="tab" active={mode === 'b'} onClick={() => setMode('b')}>T568B</Control>
        <Control role="tab" active={mode === 'compare'} onClick={() => setMode('compare')}>{tr(language, 'เปรียบเทียบ', 'Compare')}</Control>
      </TabList>
      <div className={`pinout-comparison ${mode === 'compare' ? 'is-compare' : ''}`} role="tabpanel">
        {mode !== 'b' && <WireMap pins={A} title="T568A" selected={selectedPin} onPin={setSelectedPin} highlightPins={mode === 'compare' ? signalPins : []} />}
        {mode !== 'a' && <WireMap pins={B} title="T568B" selected={selectedPin} onPin={setSelectedPin} highlightPins={mode === 'compare' ? signalPins : []} />}
      </div>
      <div className="module01-pin-inspector" aria-live="polite">
        <span style={{ background: wireColors[selectedWire] }} aria-hidden="true" />
        <div><small>PIN</small><b>{selectedPin + 1}</b></div>
        <div><small>{tr(language, 'สี', 'COLOR')}</small><b>{wireNames[selectedWire][language]}</b></div>
        <div><small>{tr(language, 'คู่สาย', 'PAIR')}</small><b>{pairs[selectedPin]}</b></div>
      </div>
      {mode === 'compare' && <p className="module01-cable-note">{tr(language, 'เน้นเฉพาะขา 1, 2, 3 และ 6; ขา 4, 5, 7 และ 8 คงเป็นกลาง', 'Only pins 1, 2, 3, and 6 are emphasized; pins 4, 5, 7, and 8 remain neutral.')}</p>}
    </LearningVisualShell>
  );
}

type LinkStateId = 'link-up' | 'cable-disconnected' | 'interface-disabled';

function LinkStatus({ language }: Pick<Props, 'language'>) {
  const [state, setState] = useState<LinkStateId>('link-up');
  const data: Record<LinkStateId, { label: string; status: string; windows: string; ios: string; explanation: string }> = {
    'link-up': { label: 'Link Up', status: '● UP', windows: tr(language, 'Windows NIC: Enabled และเชื่อมต่อ', 'Windows NIC: enabled and connected'), ios: 'Cisco IOS example: Status up · Protocol up', explanation: tr(language, 'สายเชื่อมต่อและตรวจพบเส้นทางกายภาพ แต่ยังต้องทดสอบ IP แยกต่างหาก', 'The cable is connected and a physical path is detected; IP still requires a separate test.') },
    'cable-disconnected': { label: tr(language, 'สายถูกถอด', 'Cable Disconnected'), status: '○ NO LINK', windows: tr(language, 'Windows NIC: Enabled แต่อาจแสดง Network Problem', 'Windows NIC: enabled but may show Network Problem'), ios: 'Cisco IOS context: down/down can appear when no working link exists', explanation: tr(language, 'ภาพตัวอย่างแยกปลายสายออกและปิด LED; ผล down/down เพียงอย่างเดียวไม่ได้ระบุสาเหตุ', 'The example separates the cable ends and turns the LED off; down/down alone does not identify the cause.') },
    'interface-disabled': { label: tr(language, 'ปิด Interface', 'Interface Disabled'), status: '⊘ DISABLED', windows: tr(language, 'Windows NIC: Disabled', 'Windows NIC: disabled'), ios: 'Cisco IOS context: administratively down/down is device-side terminology', explanation: tr(language, 'สายยังเสียบอยู่ แต่ Adapter ถูกปิด คำของ Windows และ Cisco IOS เป็นคนละบริบท', 'The cable remains attached, but the adapter is disabled. Windows and Cisco IOS use different terminology.') },
  };
  const item = data[state];
  return (
    <LearningVisualShell
      title={tr(language, 'ทดลองสถานะ NIC และสาย', 'LINK STATE LAB')}
      caption={tr(language, 'Enabled/Disabled อ้างอิง NIC PDF; up/up, down/down และ administratively down/down อ้างอิง Cisco IOS lab หน้า 4–5', 'Enabled/Disabled comes from the NIC PDF; up/up, down/down, and administratively down/down come from the Cisco IOS lab, pages 4–5.')}
    >
      <TabList label={tr(language, 'เลือกสถานะการเชื่อมต่อ', 'Select link state')}>
        {(Object.keys(data) as LinkStateId[]).map((id) => <Control key={id} role="tab" active={state === id} onClick={() => setState(id)}>{data[id].label}</Control>)}
      </TabList>
      <div className="link-demo module01-link-lab" role="tabpanel">
        <NetworkDevice type="pc" label={state === 'interface-disabled' ? 'PC-A · DISABLED' : 'PC-A'} selected={state === 'link-up'} displayOnly />
        <div className={`module01-physical-cable ${state === 'cable-disconnected' ? 'is-disconnected' : state === 'interface-disabled' ? 'is-disabled' : 'is-up'}`} aria-label={state === 'cable-disconnected' ? 'Cable disconnected' : 'Cable connected'}>
          <motion.i animate={{ x: state === 'cable-disconnected' ? -12 : 0 }} /><motion.i animate={{ x: state === 'cable-disconnected' ? 12 : 0 }} />
        </div>
        <div className={`module01-port-led ${state === 'link-up' ? 'is-on' : ''}`}><i aria-hidden="true" /><span>LED {state === 'link-up' ? 'ON' : 'OFF'}</span></div>
        <NetworkDevice type="switch" label="SW1" selected={state === 'link-up'} displayOnly />
        <AnimatePresence mode="wait">
          <motion.div key={state} className="module01-state-readout" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
            <b>{item.status}</b>
            <span>{item.windows}</span>
            <code>{item.ios}</code>
            <small>{item.explanation}</small>
          </motion.div>
        </AnimatePresence>
      </div>
    </LearningVisualShell>
  );
}

type ScenarioId = 'cable-disconnected' | 'nic-disabled' | 'wrong-ip' | 'success';

function Troubleshooting({ language }: Pick<Props, 'language'>) {
  const [scenario, setScenario] = useState<ScenarioId>('cable-disconnected');
  const [checkStep, setCheckStep] = useState(0);
  const trafficLimit = scenario === 'success' ? 3 : scenario === 'wrong-ip' ? 2 : 0;
  const traffic = useSequence(trafficLimit, 620);
  const scenarios: Record<ScenarioId, string> = {
    'cable-disconnected': tr(language, 'สายถูกถอด', 'Cable Disconnected'),
    'nic-disabled': tr(language, 'NIC ถูกปิด', 'NIC Disabled'),
    'wrong-ip': tr(language, 'Link มี แต่ IP ผิด', 'Link Up but IP Incorrect'),
    success: tr(language, 'เส้นทางสำเร็จ', 'Successful Path'),
  };
  const checks = language === 'th'
    ? ['สายทางกายภาพ', 'สถานะ Link', 'สถานะ NIC', 'รายละเอียด Adapter/IP', 'ปลายทางใกล้', 'ปลายทางไกล']
    : ['Physical cable', 'Link state', 'NIC state', 'Adapter/IP details', 'Nearby destination', 'Remote destination'];
  const expected = language === 'th'
    ? ['สายเสียบแน่นและลำดับขาถูกต้อง', 'มีสถานะ Link ที่ใช้งานได้', 'Adapter ถูก Enable', 'ค่าของ Adapter ตรงกับแผน', 'ปลายทางใกล้ตอบสนอง', 'ปลายทางไกลตอบสนอง']
    : ['Cable seated and pin mapping correct', 'An operational link state', 'Adapter enabled', 'Adapter values match the plan', 'Nearby destination responds', 'Remote destination responds'];
  const failureStep: Record<ScenarioId, number | null> = { 'cable-disconnected': 0, 'nic-disabled': 2, 'wrong-ip': 3, success: null };
  const failedAt = failureStep[scenario];
  const beforeFailure = failedAt === null || checkStep < failedAt;
  const atFailure = failedAt === checkStep;
  const observed = scenario === 'success'
    ? tr(language, 'ผ่าน — หลักฐานตรงตามที่คาดหวัง', 'Pass — evidence matches the expected state')
    : beforeFailure
      ? tr(language, 'ผ่าน — ตรวจขั้นถัดไป', 'Pass — continue to the next check')
      : atFailure
        ? scenario === 'cable-disconnected'
          ? tr(language, 'ปลายสายแยกออกและ LED ดับ', 'Cable ends are separated and the LED is off')
          : scenario === 'nic-disabled'
            ? tr(language, 'Adapter แสดง Disabled', 'The adapter reports Disabled')
            : tr(language, 'Physical Link ยัง UP แต่ค่า IP ไม่ตรงกับแผน', 'Physical link remains UP, but the IP value does not match the plan')
        : tr(language, 'การทดสอบถัดไปถูกกั้นด้วยปัญหาที่พบก่อนหน้า', 'A previously discovered fault blocks the later test');
  const conclusion = scenario === 'success'
    ? tr(language, 'เส้นทางผ่านทั้งการตรวจทางกายภาพและการทดสอบปลายทาง', 'The path passes physical inspection and endpoint testing')
    : atFailure
      ? scenario === 'wrong-ip'
        ? tr(language, 'Physical Link ≠ การสื่อสารเครือข่ายสำเร็จ', 'Physical Link ≠ Successful Network Communication')
        : tr(language, 'หยุดและแก้ขอบเขตนี้ก่อนขยายการทดสอบ', 'Stop and resolve this boundary before expanding the test')
      : beforeFailure
        ? tr(language, 'ยังไม่พบปัญหาในขอบเขตนี้', 'No problem found at this boundary')
        : tr(language, 'กลับไปแก้จุดล้มเหลวก่อน', 'Return to the failure boundary first');
  const chooseScenario = (id: ScenarioId) => {
    setScenario(id);
    setCheckStep(0);
    traffic.reset();
  };
  const physicalLinks = scenario !== 'cable-disconnected';
  const trafficCanLeave = scenario !== 'cable-disconnected' && scenario !== 'nic-disabled';

  return (
    <LearningVisualShell title={tr(language, 'Lab ตรวจจากใกล้ไปไกล', 'NEAR-TO-FAR TROUBLESHOOTING LAB')}>
      <TabList label={tr(language, 'เลือกสถานการณ์', 'Select troubleshooting scenario')}>
        {(Object.keys(scenarios) as ScenarioId[]).map((id) => <Control key={id} role="tab" active={scenario === id} onClick={() => chooseScenario(id)}>{scenarios[id]}</Control>)}
      </TabList>
      <div className="module01-test-path" aria-label="PC-A to SW1 to gateway to PC-B" data-physical-state={physicalLinks ? 'up' : 'down'} data-logical-state={scenario === 'wrong-ip' ? 'failed' : scenario === 'success' ? 'passed' : 'blocked'}>
        <NetworkDevice type="pc" label={scenario === 'nic-disabled' ? 'PC-A · NIC DISABLED' : 'PC-A'} selected={traffic.step === 0} displayOnly />
        <Link active={physicalLinks} packet={traffic.running && trafficCanLeave && traffic.step === 1} reduce={traffic.reduce} />
        <NetworkDevice type="switch" label="SW1" selected={traffic.step === 1} displayOnly />
        <Link active={physicalLinks} packet={traffic.running && trafficCanLeave && traffic.step === 2} reduce={traffic.reduce} />
        <NetworkDevice type="router" label="GATEWAY" selected={traffic.step === 2} displayOnly />
        <Link active={physicalLinks} packet={traffic.running && scenario === 'success' && traffic.step === 3} reduce={traffic.reduce} />
        <NetworkDevice type="pc" label="PC-B" selected={scenario === 'success' && traffic.step === 3} displayOnly />
      </div>
      <div className="module01-traffic-status" aria-live="polite">
        <span>{scenario === 'success' ? 'END-TO-END PASS' : scenario === 'wrong-ip' ? 'PHYSICAL UP · LOGICAL TEST FAIL' : 'TRAFFIC STOPPED AT PC-A'}</span>
        <Control onClick={traffic.replay} label={tr(language, 'เล่น Traffic ตามสถานการณ์', 'Play scenario traffic')}><Play />{tr(language, 'เล่น Traffic', 'Play Traffic')}</Control>
      </div>
      {scenario === 'wrong-ip' && <p className="module01-higher-layer-note">{tr(language, 'ปัญหาอาจอยู่ในชั้นที่สูงขึ้น เช่นการกำหนด IP หรือการกำหนดค่าเครือข่าย ซึ่งจะเรียนในบทถัดไป', 'The problem may exist at a higher layer, such as IP configuration or later network configuration topics.')}</p>}
      <div className="connectivity-check module01-scenario">
        <div role="list" aria-label={tr(language, 'ขั้นตอน Troubleshooting', 'Troubleshooting steps')}>
          {checks.map((item, index) => <button type="button" role="listitem" key={item} onClick={() => setCheckStep(index)} aria-current={checkStep === index ? 'step' : undefined} className={checkStep === index ? 'is-selected' : ''}><span>{index + 1}</span>{item}</button>)}
        </div>
        <article aria-live="polite">
          <small>STEP {checkStep + 1} / 6</small>
          <h3>{checks[checkStep]}</h3>
          <dl className="module01-diagnostic-result">
            <div><dt>{tr(language, 'ตรวจอะไร', 'Check')}</dt><dd>{checks[checkStep]}</dd></div>
            <div><dt>{tr(language, 'คาดหวังอะไร', 'Expected')}</dt><dd>{expected[checkStep]}</dd></div>
            <div><dt>{tr(language, 'ผลที่พบ', 'Observed')}</dt><dd className={atFailure ? 'scenario-fail' : 'scenario-pass'}>{observed}</dd></div>
            <div><dt>{tr(language, 'สรุป', 'Conclusion')}</dt><dd>{conclusion}</dd></div>
          </dl>
          <code>{checkStep === 3 ? 'ipconfig /all' : checkStep >= 4 ? 'ping &lt;destination&gt;' : tr(language, 'ตรวจด้วยสายตา / Network Connections', 'Visual check / Network Connections')}</code>
        </article>
      </div>
      <Control onClick={() => setCheckStep((value) => Math.min(checks.length - 1, value + 1))}><StepForward />{tr(language, 'ตรวจทีละขั้น', 'Check Step')}</Control>
    </LearningVisualShell>
  );
}

type ConceptId = 'end-device' | 'nic' | 'port' | 'ethernet-media' | 'rj45' | 't568' | 'link-state' | 'connectivity-test';

function ModuleMap({ language }: Pick<Props, 'language'>) {
  const [active, setActive] = useState<ConceptId>('end-device');
  const [showDown, setShowDown] = useState(false);
  const traffic = useSequence(3, 520);
  const concepts: Array<{ id: ConceptId; label: string; target: number | null; topology: string; detail: string }> = [
    { id: 'end-device', label: 'End Device', target: 0, topology: 'PC-A', detail: tr(language, 'PC-A เป็นจุดเริ่มต้นหรือปลายทางของข้อมูล', 'PC-A is a source or destination for data.') },
    { id: 'nic', label: 'NIC', target: 0, topology: 'PC-A · NIC', detail: tr(language, 'NIC เป็นจุดที่ระบบปฏิบัติการใช้เชื่อมต่อเครือข่าย', 'The operating system uses the NIC to attach to the network.') },
    { id: 'port', label: 'Port', target: 1, topology: 'SW1 · Fa0/1', detail: tr(language, 'Fa0/1 เป็นพอร์ตตัวอย่างบน SW1', 'Fa0/1 is the example attachment port on SW1.') },
    { id: 'ethernet-media', label: 'Ethernet Media', target: null, topology: 'PC-A ↔ SW1 · Ethernet media', detail: tr(language, 'สายเชื่อม NIC เข้ากับพอร์ต', 'The medium connects the NIC to a port.') },
    { id: 'rj45', label: 'RJ45 / 8P8C', target: null, topology: 'PC-A cable end ↔ SW1 port', detail: tr(language, 'หัวต่อวางตัวนำลงในตำแหน่งขา 1–8', 'The connector places conductors into pin positions 1–8.') },
    { id: 't568', label: 'T568A/B', target: null, topology: 'PC-A ↔ SW1 · cable termination', detail: tr(language, 'มาตรฐานกำหนดลำดับสีที่แต่ละปลายสาย', 'The standards define conductor order at each cable end.') },
    { id: 'link-state', label: 'Link State', target: null, topology: tr(language, 'ทุกลิงก์ทางกายภาพ', 'All physical links'), detail: tr(language, 'สถานะกายภาพต้องแยกจากผลการสื่อสารระดับเครือข่าย', 'Physical state must be separated from network-communication results.') },
    { id: 'connectivity-test', label: 'Connectivity Test', target: 3, topology: 'PC-A → DESTINATION', detail: tr(language, 'ทดสอบ Traffic จากต้นทางไปปลายทาง', 'Test traffic from source to destination.') },
  ];
  const item = concepts.find((concept) => concept.id === active) ?? concepts[0];
  const choose = (id: ConceptId) => {
    setActive(id);
    if (id === 'connectivity-test') traffic.replay();
    else traffic.pause();
  };
  const firstLinkFocused = active === 'nic' || active === 'port' || active === 'ethernet-media' || active === 'rj45' || active === 't568' || active === 'link-state' || active === 'connectivity-test';
  const wholePathFocused = active === 'link-state' || active === 'connectivity-test';
  const linksUp = active !== 'link-state' || !showDown;
  const firstLinkBadge = active === 'ethernet-media' ? 'MEDIA' : active === 'rj45' ? '8P8C' : active === 't568' ? 'T568A/B' : active === 'link-state' ? (showDown ? 'DOWN' : 'UP') : undefined;

  return (
    <LearningVisualShell title={tr(language, 'แผนที่แนวคิด Module 01', 'MODULE 01 CONCEPT MAP')}>
      <div className="module01-test-path module01-summary-path" data-active-concept={active} data-link-state={linksUp ? 'up' : 'down'}>
        <NetworkDevice type="pc" label={active === 'nic' ? 'PC-A · NIC' : 'PC-A'} selected={item.target === 0 || (traffic.running && traffic.step === 0)} displayOnly />
        <Link active={linksUp} focused={firstLinkFocused} badge={firstLinkBadge} packet={traffic.running && traffic.step === 1} reduce={traffic.reduce} />
        <NetworkDevice type="switch" label={active === 'port' ? 'SW1 · Fa0/1' : 'SW1'} selected={item.target === 1 || (traffic.running && traffic.step === 1)} displayOnly />
        <Link active={linksUp} focused={wholePathFocused} packet={traffic.running && traffic.step === 2} reduce={traffic.reduce} />
        <NetworkDevice type="router" label="R1" selected={item.target === 2 || (traffic.running && traffic.step === 2)} displayOnly />
        <Link active={linksUp} focused={wholePathFocused} packet={traffic.running && traffic.step === 3} reduce={traffic.reduce} />
        <NetworkDevice type="server" label="DESTINATION" selected={item.target === 3 || (traffic.running && traffic.step === 3)} displayOnly />
      </div>
      <div className="module01-topology-connection" aria-live="polite"><span>{tr(language, 'แนวคิดที่เลือก → ตำแหน่งใน Topology', 'Selected concept → topology location')}</span><b>{item.topology}{active === 'link-state' ? ` · ${showDown ? 'DOWN' : 'UP'}` : ''}</b></div>
      <div className="module01-concepts" role="tablist" aria-label={tr(language, 'เลือกแนวคิดสรุป', 'Select recap concept')}>
        {concepts.map((concept) => <Control key={concept.id} role="tab" active={active === concept.id} onClick={() => choose(concept.id)}><Check />{concept.label}</Control>)}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={active} className="module01-recap-detail" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <div><Lightbulb aria-hidden="true" /><p><b>{item.label}</b>{item.detail}</p></div>
          {active === 'rj45' && <div className="module01-mini-connector" aria-label="Eight-pin connector">{B.map((wire, index) => <i key={wire} style={{ background: wireColors[wire] }}><span>{index + 1}</span></i>)}</div>}
          {active === 't568' && <WireMap pins={B} title="T568B" highlightPins={signalPins} compact />}
          {active === 'link-state' && <button type="button" className="module01-link-toggle" onClick={() => setShowDown((value) => !value)} aria-pressed={showDown}><span className={showDown ? 'status-down' : 'status-up'}>● {showDown ? 'DOWN' : 'UP'}</span>{tr(language, 'สลับสถานะ', 'Toggle state')}</button>}
          {active === 'connectivity-test' && <Control onClick={traffic.replay}><Play />{tr(language, 'ทดสอบอีกครั้ง', 'Test Again')}</Control>}
        </motion.div>
      </AnimatePresence>
    </LearningVisualShell>
  );
}

export const Module01Visual: React.FC<Props> = ({ index, language }) => {
  const visuals = useMemo(() => [
    <NetworkConcepts language={language} />,
    <DeviceExplorer language={language} />,
    <PortExplorer language={language} />,
    <MediaExplorer language={language} />,
    <Termination language={language} />,
    <CableComparison language={language} />,
    <PinStandards language={language} />,
    <LinkStatus language={language} />,
    <Troubleshooting language={language} />,
    <ModuleMap language={language} />,
  ], [language]);
  return visuals[index] ?? null;
};
