import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  Modal,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { apiFetch } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';

export default function AdminScreen() {
  const { user, logout } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();

  // Pestaña activa: 'LOANS' | 'INVENTORY'
  const [activeTab, setActiveTab] = useState('LOANS');

  // Datos
  const [loans, setLoans] = useState([]);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Escáner QR Nativo
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [manualLoanId, setManualLoanId] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Modal CRUD de Inventario
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [savingItem, setSavingItem] = useState(false);
  const [itemForm, setItemForm] = useState({
    codigo: '',
    nombre: '',
    deporte: '',
    estadoFisico: 'BUENO',
    cantidadTotal: '10',
    disponibles: '10',
  });

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const isLoanActive = (status) => {
    const normalized = String(status || '').toUpperCase();
    return normalized === 'ACTIVO' || normalized === 'ACTIVE' || normalized === 'PENDIENTE';
  };

  const loadAdminData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setIsLoading(true);
    try {
      const [loansRes, itemsRes] = await Promise.all([
        apiFetch('/api/sports/loans'),
        apiFetch('/api/sports/items'),
      ]);

      const rawLoans = Array.isArray(loansRes) ? loansRes : loansRes.loans || loansRes.data || [];
      const rawItems = Array.isArray(itemsRes) ? itemsRes : itemsRes.items || itemsRes.data || [];

      const normalizedItems = rawItems.map((i) => ({
        id:
          i.id ??
          i._id ??
          i.id_material ??
          i.idMaterial ??
          i.itemId ??
          i.id_item,
        codigo: i.codigo || 'S/C',
        nombre: i.nombre || 'Material',
        deporte: i.deporte || 'General',
        estadoFisico: (i.estadoFisico || i['estado Fisico'] || 'BUENO').toUpperCase(),
        cantidadTotal: Number(i.cantidadTotal ?? i.disponibles ?? 0),
        disponibles: Number(i.disponibles ?? 0),
      }));

      const itemsById = {};
      normalizedItems.forEach((it) => {
        if (it.id !== undefined && it.id !== null) {
          itemsById[String(it.id)] = it;
        }
      });

      setItems(normalizedItems);

      setLoans(
        rawLoans.map((l) => {
          const linkedItemId = l.itemId ?? l.id_material ?? l.materialId ?? l.item?.id;
          const matchedItem = linkedItemId !== undefined ? itemsById[String(linkedItemId)] : null;

          return {
            id:
              l.id ??
              l._id ??
              l.id_prestamo ??
              l.idPrestamo ??
              l.loanId ??
              l.id_loan,
            studentName:
              l.user?.nombre ||
              l.usuario?.nombre ||
              l.alumno?.nombre ||
              l.nombreUsuario ||
              l.alumnoNombre ||
              'Estudiante UTR',
            matricula:
              l.user?.matricula ||
              l.usuario?.matricula ||
              l.alumno?.matricula ||
              l.matricula ||
              'S/M',
            itemName:
              l.item?.nombre ||
              l.material?.nombre ||
              l.sportItem?.nombre ||
              l.nombreMaterial ||
              matchedItem?.nombre ||
              'Material deportivo',
            cantidad: Number(l.cantidad ?? 1),
            cancha: l.canchaOActividad || l.actividad || 'Campus UTR',
            estado: String(l.estado || l.status || 'ACTIVO').toUpperCase(),
          };
        })
      );
    } catch (err) {
      Alert.alert('Error de carga', err.message || 'No se pudieron obtener los datos.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData(true);
  }, [loadAdminData]);

  const onRefresh = () => {
    setIsRefreshing(true);
    loadAdminData(false);
  };

  // Procesar devolución directamente sobre PATCH sin ocultar errores con POST 404
 // Procesar devolución con el esquema exacto del backend ("BUENO" | "DANADO")
  const executeLoanReturn = async (loanId, estadoDevolucion = 'BUENO') => {
    try {
      await apiFetch(`/api/sports/loans/${loanId}/return`, {
        method: 'PATCH',
        body: { estadoDevolucion },
      });

      Alert.alert(
        'Devolución registrada',
        `El préstamo #${loanId} se registró como DEVUELTO (${estadoDevolucion}) y el stock fue restaurado.`
      );
      loadAdminData(false);
    } catch (err) {
      Alert.alert(
        'No se pudo devolver',
        err.message || 'Verifica que el préstamo siga activo.'
      );
    }
  };

  // Abrir cámara verificando permisos
  const handleOpenScanner = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert(
          'Permiso requerido',
          'Habilita el acceso a la cámara en Configuración > Expo Go > Cámara.'
        );
        return;
      }
    }
    setManualLoanId('');
    setCameraReady(false);
    setScanLocked(false);
    setKeyboardVisible(false);
    setScannerOpen(true);
  };

  // Lectura validada de código QR
  const handleBarCodeScanned = ({ data }) => {
    if (!cameraReady || scanLocked) return;

    const raw = String(data || '').trim();
    if (!raw) return;

    let extractedId = '';
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.type === 'UTR_LOAN_RETURN' && (parsed?.loanId || parsed?.id)) {
        extractedId = String(parsed.loanId || parsed.id).trim();
      }
    } catch {
      if (/^[a-zA-Z0-9_-]{1,36}$/.test(raw)) {
        extractedId = raw;
      }
    }

    if (!extractedId) return;

    setScanLocked(true);
    setScannerOpen(false);

    Alert.alert(
      'Pase QR detectado',
      `Selecciona el estado de recepción para el préstamo #${extractedId}:`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Buen estado', onPress: () => executeLoanReturn(extractedId, 'BUENO') },
        {
          text: 'Dañado',
          style: 'destructive',
          onPress: () => executeLoanReturn(extractedId, 'DANADO'),
        },
      ]
    );
  };

  const handleManualReturn = () => {
    Keyboard.dismiss();
    const cleanId = manualLoanId.trim();
    if (!cleanId) {
      Alert.alert('Folio vacío', 'Ingresa el número de folio del préstamo.');
      return;
    }
    setScannerOpen(false);
    Alert.alert(
      'Confirmar devolución',
      `Selecciona el estado de recepción para el folio #${cleanId}:`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Buen estado', onPress: () => executeLoanReturn(cleanId, 'BUENO') },
        {
          text: 'Dañado',
          style: 'destructive',
          onPress: () => executeLoanReturn(cleanId, 'DANADO'),
        },
      ]
    );
  };

  // Abrir modal de creación/edición de material
  const openCreateModal = () => {
    setEditingItem(null);
    setItemForm({
      codigo: '',
      nombre: '',
      deporte: '',
      estadoFisico: 'BUENO',
      cantidadTotal: '10',
      disponibles: '10',
    });
    setItemModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setItemForm({
      codigo: item.codigo,
      nombre: item.nombre,
      deporte: item.deporte,
      estadoFisico: item.estadoFisico,
      cantidadTotal: String(item.cantidadTotal),
      disponibles: String(item.disponibles),
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = async () => {
    if (!itemForm.codigo.trim() || !itemForm.nombre.trim() || !itemForm.deporte.trim()) {
      Alert.alert('Campos requeridos', 'Completa código, nombre y disciplina deportiva.');
      return;
    }

    const total = Number(itemForm.cantidadTotal);
    const avail = Number(itemForm.disponibles);
    if (Number.isNaN(total) || total < 0 || Number.isNaN(avail) || avail < 0 || avail > total) {
      Alert.alert('Cantidades inválidas', 'Disponibles debe ser menor o igual al stock total.');
      return;
    }

    setSavingItem(true);
    try {
      const payload = {
        codigo: itemForm.codigo.trim().toUpperCase(),
        nombre: itemForm.nombre.trim(),
        deporte: itemForm.deporte.trim(),
        estadoFisico: itemForm.estadoFisico,
        cantidadTotal: total,
        disponibles: avail,
      };

      if (editingItem) {
        await apiFetch(`/api/sports/items/${editingItem.id}`, {
          method: 'PUT',
          body: payload,
        });
      } else {
        await apiFetch('/api/sports/items', {
          method: 'POST',
          body: payload,
        });
      }

      setItemModalOpen(false);
      loadAdminData(false);
    } catch (err) {
      Alert.alert('Error al guardar', err.message || 'No se pudo guardar el material.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = (item) => {
    Alert.alert(
      'Eliminar material',
      `¿Seguro que deseas eliminar "${item.nombre}" (${item.codigo}) del inventario?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiFetch(`/api/sports/items/${item.id}`, { method: 'DELETE' });
              loadAdminData(false);
            } catch (err) {
              Alert.alert(
                'No se pudo eliminar',
                err.message || 'Verifica si tiene préstamos asociados.'
              );
            }
          },
        },
      ]
    );
  };

  // PANTALLA COMPLETA DE ESCÁNER QR (responsiva al abrir el teclado)
  if (scannerOpen) {
    return (
      <View style={styles.scannerFullScreen}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          onCameraReady={() => {
            setTimeout(() => setCameraReady(true), 500);
          }}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={cameraReady && !scanLocked ? handleBarCodeScanned : undefined}
        />

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <SafeAreaView style={styles.scannerOverlay} pointerEvents="box-none">
            {/* Cabecera con cierre rápido siempre accesible */}
            <View style={styles.scannerTopBar}>
              <View style={styles.scannerHeaderBox}>
                <Text style={styles.scannerTitle}>Escáner de Devolución UTR</Text>
                <Text style={styles.scannerHint}>
                  {cameraReady
                    ? 'Apunta la cámara al Pase QR del estudiante'
                    : 'Iniciando cámara...'}
                </Text>
              </View>
              <Pressable
                style={styles.topClosePill}
                onPress={() => {
                  Keyboard.dismiss();
                  setScannerOpen(false);
                }}
              >
                <Text style={styles.topClosePillText}>✕ Cerrar</Text>
              </Pressable>
            </View>

            {/* Visor QR: se oculta al abrir el teclado para dar espacio a los controles */}
            {!keyboardVisible ? (
              <View style={styles.targetFrame} pointerEvents="none" />
            ) : null}

            {/* Controles inferiores que suben automáticamente sobre el teclado */}
            <View style={styles.scannerFooter}>
              <View style={styles.manualRow}>
                <TextInput
                  style={styles.manualInput}
                  placeholder="O ingresa ID folio (ej. 60)..."
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  returnKeyType="done"
                  onSubmitEditing={handleManualReturn}
                  value={manualLoanId}
                  onChangeText={setManualLoanId}
                />
                <Pressable style={styles.manualConfirmBtn} onPress={handleManualReturn}>
                  <Text style={styles.manualConfirmText}>Devolver</Text>
                </Pressable>
              </View>

              <View style={styles.scannerBottomBtns}>
                {keyboardVisible ? (
                  <Pressable
                    style={styles.dismissKeyboardBtn}
                    onPress={() => Keyboard.dismiss()}
                  >
                    <Text style={styles.dismissKeyboardText}>Bajar teclado</Text>
                  </Pressable>
                ) : null}

                <Pressable
                  style={[styles.closeScannerBtn, keyboardVisible && { flex: 1 }]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setScannerOpen(false);
                  }}
                >
                  <Text style={styles.closeScannerText}>Cerrar escáner</Text>
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  const renderLoanRow = ({ item }) => {
    const active = isLoanActive(item.estado);
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.codeLabel}>Folio #{String(item.id ?? '').slice(-6)}</Text>
          <View style={[styles.badge, active ? styles.badgeWarn : styles.badgeSuccess]}>
            <Text style={[styles.badgeText, active ? styles.textWarn : styles.textSuccess]}>
              {active ? 'ACTIVO' : 'DEVUELTO'}
            </Text>
          </View>
        </View>

        <Text style={styles.cardTitle}>
          {item.itemName} ({item.cantidad} unid.)
        </Text>
        <Text style={styles.cardSub}>
          Alumno: {item.studentName} · Mat. {item.matricula}
        </Text>
        <Text style={styles.cardSub}>Actividad: {item.cancha}</Text>

        {active ? (
          <Pressable
            style={styles.returnBtn}
            onPress={() =>
              Alert.alert(
                'Confirmar devolución',
                `¿En qué estado se recibe "${item.itemName}" (Folio #${item.id})?`,
                [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: 'Buen estado', onPress: () => executeLoanReturn(item.id, 'BUENO') },
                  {
                    text: 'Dañado',
                    style: 'destructive',
                    onPress: () => executeLoanReturn(item.id, 'DANADO'),
                  },
                ]
              )
            }
          >
            <Text style={styles.returnBtnText}>Marcar Devuelto ✓</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const renderInventoryRow = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.codeLabel}>{item.codigo}</Text>
        <View style={styles.badgeInfo}>
          <Text style={styles.textInfo}>{item.estadoFisico}</Text>
        </View>
      </View>

      <Text style={styles.cardTitle}>{item.nombre}</Text>
      <Text style={styles.cardSub}>
        Disciplina: {item.deporte} · Stock: {item.disponibles} / {item.cantidadTotal} disponibles
      </Text>

      <View style={styles.crudRow}>
        <Pressable style={styles.editBtn} onPress={() => openEditModal(item)}>
          <Text style={styles.editBtnText}>Editar</Text>
        </Pressable>
        <Pressable style={styles.deleteBtn} onPress={() => handleDeleteItem(item)}>
          <Text style={styles.deleteBtnText}>Eliminar</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      {/* Cabecera Admin */}
      <SafeAreaView edges={['top']} style={styles.headerSafe}>
        <View style={styles.header}>
          <View>
            <View style={styles.adminPill}>
              <Text style={styles.adminPillText}>PANEL ADMINISTRATIVO UTR</Text>
            </View>
            <Text style={styles.adminName}>{user?.nombre || 'Encargado Deportes'}</Text>
          </View>
          <Pressable style={styles.logoutBtn} onPress={logout}>
            <Text style={styles.logoutText}>Salir</Text>
          </Pressable>
        </View>

        {/* Tabs B4 */}
        <View style={styles.tabsRow}>
          <Pressable
            style={[styles.tabBtn, activeTab === 'LOANS' && styles.tabBtnActive]}
            onPress={() => setActiveTab('LOANS')}
          >
            <Text style={[styles.tabText, activeTab === 'LOANS' && styles.tabTextActive]}>
              Préstamos y QR
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, activeTab === 'INVENTORY' && styles.tabBtnActive]}
            onPress={() => setActiveTab('INVENTORY')}
          >
            <Text style={[styles.tabText, activeTab === 'INVENTORY' && styles.tabTextActive]}>
              Inventario ({items.length})
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>

      {/* Acción principal según pestaña */}
      <View style={styles.actionBanner}>
        {activeTab === 'LOANS' ? (
          <Pressable style={styles.scanPrimaryBtn} onPress={handleOpenScanner}>
            <Text style={styles.scanPrimaryBtnText}>Escanear Pase QR de Devolución</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.scanPrimaryBtn} onPress={openCreateModal}>
            <Text style={styles.scanPrimaryBtnText}>+ Agregar Nuevo Material</Text>
          </Pressable>
        )}
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#E11D48" />
        </View>
      ) : activeTab === 'LOANS' ? (
        <FlatList
          data={loans}
          keyExtractor={(item, index) => String(item.id ?? index)}
          renderItem={renderLoanRow}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor="#E11D48" />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No hay préstamos registrados en el sistema.</Text>
          }
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, index) => String(item.id ?? item.codigo ?? index)}
          renderItem={renderInventoryRow}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor="#E11D48" />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No hay artículos en el inventario.</Text>
          }
        />
      )}

      {/* MODAL CREAR / EDITAR INVENTARIO */}
      <Modal
        visible={itemModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => !savingItem && setItemModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView contentContainerStyle={styles.formModalCard}>
            <Text style={styles.eyebrow}>
              {editingItem ? 'EDITAR MATERIAL' : 'NUEVO MATERIAL DEPORTIVO'}
            </Text>
            <Text style={styles.modalTitle}>
              {editingItem ? editingItem.nombre : 'Registrar en Inventario'}
            </Text>

            <Text style={styles.label}>Código interno</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej. FUT-005"
              autoCapitalize="characters"
              value={itemForm.codigo}
              onChangeText={(t) => setItemForm((p) => ({ ...p, codigo: t }))}
              editable={!editingItem && !savingItem}
            />

            <Text style={styles.label}>Nombre del material</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej. Balón Fútbol Profesional"
              value={itemForm.nombre}
              onChangeText={(t) => setItemForm((p) => ({ ...p, nombre: t }))}
              editable={!savingItem}
            />

            <Text style={styles.label}>Disciplina deportiva</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej. Fútbol, Básquetbol, Voleibol"
              value={itemForm.deporte}
              onChangeText={(t) => setItemForm((p) => ({ ...p, deporte: t }))}
              editable={!savingItem}
            />

            <Text style={styles.label}>Estado físico</Text>
            <View style={styles.conditionRow}>
              {['NUEVO', 'BUENO', 'DESGASTADO'].map((cond) => (
                <Pressable
                  key={cond}
                  style={[
                    styles.condOption,
                    itemForm.estadoFisico === cond && styles.condOptionActive,
                  ]}
                  onPress={() => setItemForm((p) => ({ ...p, estadoFisico: cond }))}
                >
                  <Text
                    style={[
                      styles.condOptionText,
                      itemForm.estadoFisico === cond && styles.condOptionTextActive,
                    ]}
                  >
                    {cond}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.twoCols}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Stock total</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={itemForm.cantidadTotal}
                  onChangeText={(t) => setItemForm((p) => ({ ...p, cantidadTotal: t }))}
                  editable={!savingItem}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Disponibles</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={itemForm.disponibles}
                  onChangeText={(t) => setItemForm((p) => ({ ...p, disponibles: t }))}
                  editable={!savingItem}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setItemModalOpen(false)}
                disabled={savingItem}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, savingItem && { opacity: 0.7 }]}
                onPress={handleSaveItem}
                disabled={savingItem}
              >
                {savingItem ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Guardar cambios</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  headerSafe: { backgroundColor: '#0F172A' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  adminPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#E11D48',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  adminPillText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  adminName: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  logoutBtn: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  logoutText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 10,
    padding: 3,
  },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#FFFFFF' },
  tabText: { color: '#94A3B8', fontSize: 13, fontWeight: '700' },
  tabTextActive: { color: '#0F172A' },
  actionBanner: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  scanPrimaryBtn: {
    backgroundColor: '#E11D48',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  scanPrimaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  codeLabel: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  badgeWarn: { backgroundColor: '#FEF3C7' },
  badgeSuccess: { backgroundColor: '#DCFCE7' },
  badgeInfo: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: '800' },
  textWarn: { color: '#B45309' },
  textSuccess: { color: '#15803D' },
  textInfo: { color: '#1D4ED8', fontSize: 11, fontWeight: '800' },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  cardSub: { fontSize: 13, color: '#475569', marginBottom: 2 },
  returnBtn: {
    marginTop: 12,
    backgroundColor: '#15803D',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  returnBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  crudRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  editBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  editBtnText: { color: '#0F172A', fontSize: 13, fontWeight: '700' },
  deleteBtn: {
    flex: 1,
    backgroundColor: '#FEF2F2',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  deleteBtnText: { color: '#B91C1C', fontSize: 13, fontWeight: '700' },
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 32, fontSize: 14 },
  // Escáner QR Pantalla Completa
  scannerFullScreen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scannerOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  scannerTopBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  scannerHeaderBox: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  scannerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  scannerHint: { color: '#CBD5E1', fontSize: 12, marginTop: 2 },
  topClosePill: {
    backgroundColor: '#E11D48',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
  },
  topClosePillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  targetFrame: {
    width: 230,
    height: 230,
    borderWidth: 3,
    borderColor: '#D9F99D',
    borderRadius: 24,
    backgroundColor: 'transparent',
  },
  scannerFooter: {
    width: '100%',
    gap: 8,
    marginBottom: 4,
  },
  manualRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    padding: 8,
    borderRadius: 12,
  },
  manualInput: {
    flex: 1,
    backgroundColor: '#1E293B',
    color: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  manualConfirmBtn: {
    backgroundColor: '#15803D',
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: 'center',
  },
  manualConfirmText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  scannerBottomBtns: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  dismissKeyboardBtn: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  dismissKeyboardText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  closeScannerBtn: {
    width: '100%',
    backgroundColor: '#E11D48',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  closeScannerText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  // Modal CRUD
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  formModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 34,
  },
  eyebrow: { color: '#E11D48', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: '#1E293B', marginBottom: 5, marginTop: 8 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  conditionRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  condOption: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  condOptionActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  condOptionText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  condOptionTextActive: { color: '#FFFFFF' },
  twoCols: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelBtnText: { color: '#334155', fontWeight: '700' },
  saveBtn: {
    flex: 2,
    backgroundColor: '#E11D48',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700' },
});