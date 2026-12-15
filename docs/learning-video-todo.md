# Learning video links (TODO for a human reviewer)

The proposal (section 2.3.4.2) requires a video link for each learning module. No URLs were added automatically because they could not be verified.

Fill in `module07to17Videos` in `src/content/learning/module07to17Content.ts`. Each entry has this shape:

```ts
{ title: l('ชื่อวิดีโอภาษาไทย', 'English video title'), url: 'https://www.youtube.com/watch?v=...' }
```

Selection rules:
- Prefer official sources: Cisco, Cisco Networking Academy, or Cisco Learning Network. If none is available, choose a well-known CCNA instructor.
- The content must match the CCNA 200-301 / SRWE / ENCOR syllabus and the Cisco IOS commands used in the module.
- Open the link and confirm that it plays and is not age-restricted or set to private.
- Record the date you checked it in the PR description.
- Do not link to videos that show lab or CTF answers.

| Module | Topic | Suggested search queries |
| --- | --- | --- |
| 07 | VLAN and Trunk | `CCNA VLAN configuration switchport access vlan`, `802.1Q trunk native VLAN Cisco Packet Tracer`, `DTP dynamic auto desirable explained` |
| 08 | Inter-VLAN Routing | `router on a stick configuration Packet Tracer`, `inter-VLAN routing SVI ip routing layer 3 switch`, `encapsulation dot1Q subinterface CCNA` |
| 09 | STP and RSTP | `spanning tree root bridge election CCNA`, `RSTP port roles alternate backup`, `PortFast BPDU Guard configuration Cisco` |
| 10 | EtherChannel and LACP | `EtherChannel LACP configuration Packet Tracer`, `LACP active passive PAgP desirable auto`, `show etherchannel summary troubleshooting` |
| 11 | DHCPv4 | `Cisco router DHCP server configuration ip dhcp pool`, `DHCP DORA process explained`, `ip helper-address DHCP relay CCNA` |
| 12 | Switch Security | `port security sticky violation restrict CCNA`, `DHCP snooping configuration Cisco`, `dynamic ARP inspection VLAN hopping mitigation` |
| 13 | HSRP and Gateway Redundancy | `HSRP configuration priority preempt Packet Tracer`, `HSRP tracking decrement CCNP`, `first hop redundancy protocol explained` |
| 14 | WAN Fundamentals and Branch Connectivity | `WAN concepts CCNA ENSA demarcation CPE`, `MPLS vs IPsec VPN explained`, `floating static route backup WAN` |
| 15 | Serial, HDLC and PPP Authentication | `PPP CHAP configuration Cisco serial`, `HDLC vs PPP encapsulation CCNA`, `PPP LCP NCP phases explained` |
| 16 | DNS and Router Name Lookup | `Cisco router ip name-server ip domain lookup`, `DNS server Packet Tracer A record`, `reverse DNS PTR in-addr.arpa explained` |
| 17 | Advanced BGP and Routing Policy | `BGP best path selection Cisco weight local preference`, `BGP prefix-list route-map ENCOR`, `BGP communities no-export AS path regex` |
