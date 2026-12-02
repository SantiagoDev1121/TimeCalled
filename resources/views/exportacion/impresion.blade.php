<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>TimeCalled · {{ $titulo }}</title>
  <style>
    body { margin: 2rem; color: #0f172a; font: 14px system-ui, sans-serif; }
    h1 { margin: 0.3rem 0 1rem; }
    button { margin-bottom: 1rem; padding: 0.55rem 0.85rem; cursor: pointer; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 0.45rem; border: 1px solid #94a3b8; text-align: left; overflow-wrap: anywhere; }
    th { background: #e2e8f0; }
    @page { size: landscape; margin: 12mm; }
    @media print {
      body { margin: 0; font-size: 10pt; }
      button { display: none; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <p>TimeCalled</p>
  <h1>{{ $titulo }}</h1>
  <button type="button" onclick="window.print()">Imprimir o guardar como PDF</button>
  <table>
    <thead>
      <tr>
        @foreach ($encabezados as $encabezado)
          <th scope="col">{{ $encabezado }}</th>
        @endforeach
      </tr>
    </thead>
    <tbody>
      @forelse ($filas as $fila)
        <tr>
          @foreach ($fila as $valor)
            <td>{{ $valor }}</td>
          @endforeach
        </tr>
      @empty
        <tr><td colspan="{{ count($encabezados) }}">No hay registros para exportar.</td></tr>
      @endforelse
    </tbody>
  </table>
</body>
</html>
