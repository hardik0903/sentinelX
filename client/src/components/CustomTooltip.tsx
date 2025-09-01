export default function CustomTooltip({ active, payload, label }: any) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-zinc-900/80 p-2 border border-zinc-700 rounded-md text-sm backdrop-blur-md">
        {label && <p className="label text-zinc-400">{label}</p>}
        {data.username && <p className="label text-blue-400">{data.username}</p>}
        {payload.map((pld: any, index: number) => (
          <p key={index} style={{ color: pld.color || pld.fill }}>
            {`${pld.name}: ${pld.value?.toLocaleString?.() ?? pld.value}`}
          </p>
        ))}
      </div>
    );
  }
  return null;
}
