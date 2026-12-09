# Learning curriculum and source coverage

The course keeps existing module IDs 01–11 and adds extensions 12–17. Saved completion records are not renumbered. Modules 01–04 keep their established long-page visuals; modules 05–17 use the same reading sequence: explanation, topic diagram, CLI example, verification, common fault, interactive evidence, quiz, and practice.

## Source mapping

| Module | Topics | Supplied source PDFs |
| --- | --- | --- |
| 01 | Devices, cabling, NICs, physical connectivity | Identifying Network Devices and Cabling; Building an Ethernet Crossover Cable; Viewing Wired and Wireless NIC Information; W5_4 Building a Switch and Router Network |
| 02 | IPv4 subnetting and VLSM | Calculating IPv4 Subnets; Designing and Implementing a VLSM Addressing Scheme |
| 03 | Switching, IOS, management, persistence, recovery | W5_1 through W5_7; SRWE Module 1 Basic Config; SRWE Module 2 Switch Concept |
| 04 | IPv4/IPv6 static and default routing | W6_1 IPv4 Static and Default Routes; W6_2 IPv6 Static and Default Routes |
| 05 | RIP, single/multi-area OSPF, EIGRP, convergence | Week 10_1 Basic RIPv1,2 OSPF; Week 10_2 Basic RIPv2; W11_1 Single-Area OSPFv2; W11_2 Multi-area OSPFv2; W11_3 Basic EIGRP |
| 06 | Evidence-based troubleshooting, ping, traceroute, return routes | Week 10_3 Testing Network Connectivity with Ping and Traceroute |
| 07 | VLANs, access ports, 802.1Q, DTP, voice VLAN | SRWE Module 3 VLAN |
| 08 | Router-on-a-stick, SVIs, cross-VLAN verification | SRWE Module 4 Inter-VLAN Routing |
| 09 | STP/RSTP, roots, port roles, costs, PVST+, edge protection | SRWE Module 5 STP; ScaNv6 Chapter 3 STP |
| 10 | EtherChannel, LACP/PAgP, member consistency, hashing, failover | SRWE Module 6 EtherChannel; ScaNv6 Chapter 4-1 Etherchannel |
| 11 | DHCPv4, DORA, pools, exclusions, relay, clients, leases | SRWE Module 7 DHCPv4 |
| 12 | Port security, VLAN hopping, snooping, DAI, BPDU Guard | SRWE Module 11 Switch Security |
| 13 | HSRP groups, virtual gateway, priority, preemption, tracking | ScaNv6 Chapter 4-2 HSRP |
| 14 | WAN boundaries, service selection, VPN concepts, resilient branches | CNv6 Chapter 1 WAN |
| 15 | Serial clocking, HDLC, PPP, LCP/NCP, PAP/CHAP | CNv6 Chapter 2 PPP |
| 16 | Router DNS lookup, resolvers, records, cache, service diagnosis | 24182-reversedns (actual document title: Configure DNS on Routers) |
| 17 | Advanced BGP multihoming, prefix lists, AS-path regex, route maps, attributes, communities | ENCOR Chapter 12 Advanced BGP |

The coverage check requires every PDF in `public/learning-materials` to appear in the curriculum and every referenced PDF to exist. Coverage means each source is used for its relevant topics and linked for further reading, not that every slide is reproduced. Instructor planning notes are not presented as learner instructions.

## Practice and simulations

- Interactive diagrams and terminal outputs are teaching simulations and are labeled as such.
- Source PDF lab topologies take precedence over simplified teaching examples. Adapt interface names and features to the selected device model.
- PPP needs serial-capable devices. Advanced BGP features may require IOS/IOS XE or another supported lab platform rather than Packet Tracer.
- Every module has a downloadable ZIP exercise containing an offline HTML lab guide, a topology SVG, an address table, an evidence worksheet, editable CLI templates, and the relevant PDFs. Generate these with `npm run labs:build` after changing exercise content.
- The ZIPs are explicitly labeled build-your-own exercises; they are not native `.pkt`/`.pka` projects and do not provide automatic Packet Tracer scoring.
- Administrators can upload or replace a real `.pkt`/`.pka` for each module in learning content management. Authenticated learners see the matching native download in the lesson. Binary file uploads are limited to 25 MB and kept in `storage/learning-labs`; module metadata is persisted in `learning_module_labs`.
- No native `.pkt`/`.pka` files are fabricated. Device compatibility must be checked in Packet Tracer by the author before upload. Advanced BGP includes a reachability topology exercise and a separate policy worksheet where the simulator lacks features.
- Reading progress counts viewed sections. Completion is saved when the learner selects “Mark module complete”; viewing or answering a quiz is not automatically equivalent to completing a hands-on lab.

## Validation

Run `npm run test:learning` for source coverage, unique IDs/routes, section/diagram consistency, bilingual quiz validity, and real progress API persistence/privacy checks against a disposable SQLite database. Run `npm run lint` and `npm run build` for type/build validation.

Implementation: `expandedCourse.ts` holds the expanded text and evidence cases; `conceptFlows.ts` defines per-topic diagrams; `ExpandedLearningPage.tsx` and `CourseTopology.tsx` render the long pages and scenario topologies.
