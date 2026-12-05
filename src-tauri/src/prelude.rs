//! Importaciones comunes de los módulos `app` y `features`.

pub(crate) use serde_json::{json, Value};
pub(crate) use std::collections::HashMap;
pub(crate) use std::path::PathBuf;
pub(crate) use std::sync::atomic::{AtomicBool, Ordering};
pub(crate) use std::sync::{Arc, Mutex};
pub(crate) use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
pub(crate) use tauri_plugin_dialog::DialogExt;

pub(crate) use crate::app::{i18n::*, settings::*, state::*, toolbar::*, tray::*, windows::*};
pub(crate) use crate::core::time::*;
pub(crate) use crate::core::{bug, native, store, update, video};
pub(crate) use crate::features::capture::*;
pub(crate) use crate::features::{recording, updater};
