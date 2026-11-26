# Atari 2600A C015519 Rev. 16: approximate exterior copper

The mounted board keeps the existing 107 approximate 3D fitted placements.
An additional non-interactive 1-bit artwork layer follows visible copper-like
contrast on its component face. **Rev. 16 underside** turns over a copy of
the laminate, puts the five independently checked rear spans on top of that
appearance layer, and models the original lower EMI shield as an opaque 3D
envelope. It is a detached inspection view, not a second board mounted in
the case.

Both sources are public domain photographs by Evan-Amos:

- [Component donor](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg)
- [Solder donor](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg)

The sources match the revision, not necessarily the same physical specimen.
The packer pins both original file SHA-256s, rectifies and reflects the rear,
and reuses the earlier five-aperture registration to place it in component
coordinates. The texture is 1-bit routing contrast, not a bitmap pasted from
either photograph. It removes guarded lettering and the central shield, and
the geometry trims it at the existing plate edge and modeled holes. There
are 34,322 selected front and 131,040 selected rear pixels before this trim;
pixels are not a track count. Both face masks can retain some false positives
or miss low-contrast copper. No named nets, solder joint plating, continuity,
routes hidden by the fitted packages or lower EMI shield, or dimensions are
asserted. The [iFixit shield-off teardown](https://www.ifixit.com/Teardown/Atari+2600+Teardown/3541)
explicitly identifies Rev. 13, so its exposed underside was not substituted.
The Atari service manual is a logical reference, not physical board artwork.

Rebuild with NumPy and Pillow:

```
python tools/pack_atari2600_rev16_optical_surface.py front.jpg rear.jpg src/atari2600-rev16-optical-data.mjs
node --test tests/test_atari2600_optical.mjs
```

The Rev. 16 underside now adds 197 observed silver relief positions (joints
and plated lands) in one instanced 3D mesh. These were marked in the
1000 × 598 reduction of the same solder donor, after the above registration
and reflection, so the relief aligns with the existing optical artwork. Four
rough diameter classes indicate relative size; they are not pad-stack
dimensions. The stamped lower shield has a separate modelled fold; its face
remains opaque. Neither the joints nor the lower shield are inspection
hotspots. No concealed relief or copper is inferred.
