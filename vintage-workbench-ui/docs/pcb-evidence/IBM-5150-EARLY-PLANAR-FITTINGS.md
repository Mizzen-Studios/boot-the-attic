# IBM 5150 early planar: photographed cassette and timing fittings

The 16–64 KiB system board now includes four previously unrepresented fitted units. Locations and plan extents were read from [German's IBM PC Motherboard (1981) photograph](https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg) (3,206 × 2,294 original, SHA-256 `2b0e39a51ebef394f292f331ddbb362af86ad5e6c0e94b1dab20427a21710a38`, CC BY-SA 3.0). The runtime dimensions below use the full image resized to 1,400 × 1,002, without cropping.

| Fitted unit | Donor centre (x, y) | Corroboration |
|---|---:|---|
| Clock trimmer T1 | (402, 73) | Donor `T1` / `C.ADJ` silkscreen and [IBM August 1981 Technical Reference](https://www.minuszerodegrees.net/manuals/IBM/IBM_5150_Technical_Reference_6025005_AUG81.pdf), system board component diagram, printed 2-13. The existing neighboring Y1 crystal is unchanged. |
| Pulse Engineering PE-21199 delay module | (1277, 285) | Donor package reads `PE-21199 100 N SEC`. [Pulse Engineering period catalog advertisement](https://www.worldradiohistory.com/Archive-Electronic-Design/1978/Electronic-Design-V26-N04-1978-0215.pdf) confirms model 21199 at 100 ns. |
| Cassette motor relay | (66, 434) | Clear-cased block next to the cassette jack; IBM Technical Reference Fig. 9, printed 2-20, confirms the relay in the motor control circuit. The model represents the photographed visible strips and cover, not a measured internal construction or pinout. |
| Cassette output P4 | (1347, 468) | Donor P4 silkscreen and blue shunt; IBM Technical Reference printed 2-19 documents the 2 × 2 selector for microphone/auxiliary output. The model shows the donor's physical shunt placement without asserting the selected level. |

All are mounted on the component face and are noninteractive geometry. Heights, material finish and lead shapes are approximations. No unseen pins, copper or routing inferred. Donor-derived placements and geometry are CC BY-SA 3.0 with attribution to German; no donor raster or manufacturer documentation is distributed in this addition.

## Dipped capacitors and moulded axial bodies

Photo registration uses the same German original, now in its full 3,206 × 2,294 coordinates. Three red moulded axial packages at C8 (below the ISA socket), C9 (upper right edge), and C5 (lower right edge) replace the earlier uniform resistor-shaped approximation. Three inter-bank rows of nine dipped packages (27 total) now use the donor-visible blue/yellow case colour and upright package profiles, not resistor bodies. The original shows a row-to-parity-chip gap; the new placements keep that gap. There are also six distinct small blue packages near the cassette and keyboard connectors and seven dipped packages around the right edge. The latter replace one poorly registered generic placeholder and add six further distinguishable packages, for 12 additional fitted bodies total. The resulting passive inventory is 75 modelled bodies (32 in the existing generic layer and 43 in the dedicated photo-registered layer), not an assertion of a complete census.

Photo colours, approximate lead bends, and component-side placement are used, not capacitance values or inferred nets. The data carries only descriptive identifiers where the silkscreen is unclear. All additions are inert and batched for mobile. The existing approximate component-side trace study is unchanged; concealed and solder-side routing are still not shown.
