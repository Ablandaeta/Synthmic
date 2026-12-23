import "./Classic.css";
import { useState } from "react";
import { useSynth } from "@/hooks";
import { SynthChassis } from "@/components/layout/SynthChassis";
import { Keyboard } from "@/components/modules/Keyboard";

import { WaveformSelector } from "@/components/modules/WaveformSelector";
import { EnvelopeControl } from "@/components/modules/EnvelopeControl";
import { EqModule } from "@/components/modules/EqModule";
import { GenericControl } from "@/components/modules/GenericControl";
import { Rack } from "@/components/layout/Rack/Rack";
import { Wheels } from "@/components/modules/Wheels";

export default function Classic() {
  // LÓGICA (Estado y Audio)
  const synth = useSynth();
  const [masterVolume, setMasterVolume] = useState(synth.volume);

  const handleWakeUp = () => {
    synth.initialize();
  };

  const handleVolumeChange = (newVol: number) => {
    setMasterVolume(newVol);
    synth.setVolume(newVol);
  };


  // RENDERIZADO (Composición)
  return (
    <SynthChassis
      onWakeUp={handleWakeUp}
      // SLOT 1: HEADER
      header={
        <>
          <div className="brand-section">
            <h1>SYNTHMIC</h1>
            <small>The Monster Synth</small>
          </div>
          <a className="classic-exit" href="#">Meet the 3D one</a>
        </>
      }
      // SLOT 2: RACK DE MÓDULOS
      rack={
        <Rack>
          <WaveformSelector />
          <EnvelopeControl />
          <EqModule />
          <GenericControl
            label="VOLUME"
            moduleLabel="VOLUME"
            min={0}
            max={1}
            value={masterVolume}
            onChange={handleVolumeChange}
            formatTooltip={(v) => Math.round(v * 100) + "%"}
            knobSize={42}
          />
        </Rack>
      }
      // SLOT 3: TECLADO
      keyboard={
        <>
          <Wheels />
          <Keyboard />
        </>
      }
    />
  );
}
