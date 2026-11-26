# IBM Model F, common Type 2 83-key keyboard

This is the original keyboard pad card marked **6173520 / EC 323429**. It is exposed in the existing IBM PC's keyboard position, with a representative lower housing and metal carrier. The planar, ISA adapters and drives remain installed. The accessory is a common original PC/XT Type 2, not a claim about the keyboard originally shipped with the specific early-planar donor. The removable barrel/key assembly is not part of the inspection view and normal keyboard visuals return on exit.

## Evidence

- [Wodan's original 83-key PCB photograph](https://commons.wikimedia.org/wiki/File:IBM_Model_F_XT_PCB.png), CC BY-SA 4.0. Original 3,749 × 1,596 px PNG, SHA-256 `82288ac92c8793f6581c6f0d0c1d836df5fc6f1e0e569fd7a9c832e4b2c738a2`. The scene derives the form of the laminate, envelope, six openings, ten registered cable lands, 141 bright solder-joint candidates and 30,270 apparent visible optical marks. The latter use channel contrast local to the original photo; they are not confirmed net-to-net routing. Appearance is approximate, with no claim about paths obscured by staining, markings, wear, laminate or the unpictured face.
- [IBM 5150 Technical Reference, April 1984](https://www.minuszerodegrees.net/manuals/IBM/IBM_5150_Technical_Reference_6322507_APR84.pdf), IBM Keyboard (sheet 1 of 1), shows the keyboard controller, sense lines and capacitive matrix. [IBM 5150 keyboard type differences](https://www.minuszerodegrees.net/5150/keyboard/5150_keyboard_support.htm) distinguishes Type 1 and Type 2 external reset behaviour. No controller-side package positions were inferred from visible solder joints or the schematic.
- The original photograph is not distributed by this addition. The adaptation, `src/ibm-model-f-type2-data.mjs`, attributes Wodan and is separately licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). It contains an original 3D outline registration and processed one-bit artwork/solder locations, not photo RGB pixels. Other application code is unchanged in licence.

## Reproducibility and QA

`python tools/trace_ibm_model_f_solder.py original-donor.png src/ibm-model-f-type2-data.mjs` recreates the source-pinned adaptation; dependencies: Pillow, NumPy and SciPy. Scene tests verify keyboard replacement and restoration in the original desktop position, the seated board and carrier, three touch-selectable learning zones and passive artwork and solder relief with no pick action. Real 390×844 Chromium/SwiftShader renders are separately recorded.
