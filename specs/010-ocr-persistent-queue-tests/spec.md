# Feature Specification: OCR en Capturas, Cola Persistente y Tests Automatizados

**Feature Branch**: `010-ocr-persistent-queue-tests`  
**Created**: 2026-12-04  
**Status**: Draft  
**Input**: OCR para copiar texto de capturas, persistencia de la cola en disco entre reinicios y suite de tests básicos automatizados.

## User Scenarios & Testing

### User Story 1 - OCR en captura de pantalla (Priority: P1)
Como usuario, quiero un botón **Copiar texto (OCR)** en la barra de recorte (`Alt + S`) y en el editor para extraer el texto de la imagen seleccionada y copiarlo al portapapeles.

**Acceptance Scenarios**:
1. **Given** un recorte con texto visible, **When** hago clic en **OCR / Copiar texto**, **Then** el texto extraído se copia al portapapeles y se muestra una notificación breve.

### User Story 2 - Historial persistente de cola (Priority: P1)
Como usuario, quiero que las capturas enviadas a la cola se guarden en disco (`userData/queue-cache/`) para que sigan disponibles aunque cierre o reinicie Klipex.

**Acceptance Scenarios**:
1. **Given** 2 capturas en cola, **When** cierro y vuelvo a abrir Klipex, **Then** el carrusel de cola sigue mostrando esas 2 capturas en orden.

### User Story 3 - Tests básicos automatizados (Priority: P2)
Como desarrollador, quiero una suite de tests automatizados (`node --test`) que valide el esquema de configuraciones, la lógica de cola persistente y los contratos IPC/sintaxis.
