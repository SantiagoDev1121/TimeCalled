<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

abstract class Controller
{
    protected function exportarListado(Request $solicitud, string $titulo, array $encabezados, iterable $filas)
    {
        $datos = $solicitud->validate(['formato' => ['required', 'in:csv,excel,pdf']], [
            'formato.required' => 'Selecciona un formato de exportación.',
            'formato.in' => 'Selecciona CSV, Excel o PDF.',
        ]);
        $cabeceras = ['Cache-Control' => 'private, no-store'];
        if ($datos['formato'] === 'pdf') {
            return response()->view('exportacion.impresion', compact('titulo', 'encabezados', 'filas'), 200, $cabeceras);
        }

        if ($datos['formato'] === 'excel') {
            return response()->streamDownload(
                fn () => $this->escribirExcel($titulo, $encabezados, $filas),
                strtolower($titulo).'.xlsx',
                $cabeceras + ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
            );
        }

        return response()->streamDownload(function () use ($encabezados, $filas) {
            $salida = fopen('php://output', 'w');
            fwrite($salida, "\xEF\xBB\xBF");
            fputcsv($salida, $encabezados, escape: '');
            foreach ($filas as $fila) {
                // Los valores que parecen fórmulas se abren como texto en una hoja de cálculo.
                $celdas = array_map(fn ($valor) => is_string($valor) && preg_match('/^\s*[=+@-]/u', $valor)
                    ? "'".$valor : $valor, $fila);
                fputcsv($salida, $celdas, escape: '');
            }
            fclose($salida);
        }, strtolower($titulo).'.csv', $cabeceras + ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function escribirExcel(string $titulo, array $encabezados, iterable $filas): void
    {
        $libro = new Spreadsheet();
        try {
            $hoja = $libro->getActiveSheet();
            $hoja->setTitle($titulo)->fromArray($encabezados);
            $numeroFila = 2;
            foreach ($filas as $fila) {
                foreach ($fila as $indice => $valor) {
                    $celda = Coordinate::stringFromColumnIndex($indice + 1).$numeroFila;
                    // Los documentos y teléfonos conservan sus ceros y signos como texto.
                    $hoja->setCellValueExplicit($celda, $valor ?? '', is_int($valor)
                        ? DataType::TYPE_NUMERIC
                        : DataType::TYPE_STRING);
                }
                $numeroFila++;
            }

            $ultimaColumna = Coordinate::stringFromColumnIndex(count($encabezados));
            $tabla = 'A1:'.$ultimaColumna.($numeroFila - 1);
            $hoja->getStyle($tabla)->applyFromArray([
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'CBD5E1']]],
            ]);
            $hoja->getStyle("A1:{$ultimaColumna}1")->applyFromArray([
                'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1E3A8A']],
            ]);
            for ($indice = 1; $indice <= count($encabezados); $indice++) {
                $hoja->getColumnDimension(Coordinate::stringFromColumnIndex($indice))->setAutoSize(true);
            }
            $hoja->freezePane('A2');
            $hoja->setAutoFilter($tabla);

            (new Xlsx($libro))->save('php://output');
        } finally {
            $libro->disconnectWorksheets();
        }
    }
}
