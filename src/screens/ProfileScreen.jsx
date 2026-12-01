import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  Modal,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import MobileHeader from '../components/MobileHeader.jsx';
import { apiFetch } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProfileScreen() {
  const { user } = useAuth();

  const [loans, setLoans] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [filterTab, setFilterTab] = useState('ACTIVOS'); // 'ACTIVOS' | 'HISTORIAL'
  const [qrLoan, setQrLoan] = useState(null);

  const isLoanActive = (status) => {
    const normalized = String(status || '').toUpperCase();
    return normalized === 'ACTIVO' || normalized === 'ACTIVE' || normalized === 'PENDIENTE';
  };

  //Filtramos los prestamos, si la petición falla o se cae la aplicación se despliega un 404
  const fetchMyLoans = useCallback(async (showSpinner = true) => {
    if (showSpinner) setIsLoading(true);
    setErrorMsg('');

    try {
      let data;
      try {
        data = await apiFetch('/api/sports/loans/my');
      } catch (err) {
        if (err.status === 404) {
          data = await apiFetch('/api/sports/loans');
        } else {
          throw err;
        }
      }

      const rawList = Array.isArray(data) ? data : data.loans || data.data || [];

      const normalized = rawList.map((loan) => ({
        id: loan.id ?? loan._id,
        itemName:
          loan.item?.nombre ||
          loan.material?.nombre ||
          loan.nombreMaterial ||
          loan.itemName ||
          'Material deportivo',
        itemCode: loan.item?.codigo || loan.codigoMaterial || loan.codigo || '',
        cantidad: Number(loan.cantidad ?? 1),
        canchaOActividad: loan.canchaOActividad || loan.actividad || 'Campus UTR',
        estado: String(loan.estado || loan.status || 'ACTIVO').toUpperCase(),
        fecha: loan.createdAt || loan.fechaPrestamo || '',
      }));

      //Cuando un estudiante pida algo se actualiza el estado para mostrarle al estudiante los datos del prestamo
      setLoans(normalized);
    } catch (err) {
      setErrorMsg(err.message || 'No se pudieron cargar tus préstamos.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchMyLoans(true);
  }, [fetchMyLoans]);

  const onRefresh = () => {
    setIsRefreshing(true);
    fetchMyLoans(false);
  };

  const activeCount = useMemo(
    () => loans.filter((l) => isLoanActive(l.estado)).length,
    [loans]
  );

  const historyCount = useMemo(
    () => loans.filter((l) => !isLoanActive(l.estado)).length,
    [loans]
  );

  const filteredLoans = useMemo(() => {
    return loans.filter((l) =>
      filterTab === 'ACTIVOS' ? isLoanActive(l.estado) : !isLoanActive(l.estado)
    );
  }, [loans, filterTab]);

  const formatDate = (isoString) => {
    if (!isoString) return 'Registro reciente';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return String(isoString);
    return date.toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const qrPayload = useMemo(() => {
    if (!qrLoan) return '';
    return JSON.stringify({
      type: 'UTR_LOAN_RETURN',
      loanId: qrLoan.id,
      matricula: user?.matricula || '',
      item: qrLoan.itemName,
    });
  }, [qrLoan, user]);

  const renderHeader = () => (
    <View style={styles.listHeader}>
      <Text style={styles.eyebrow}>CONTROL DE MATERIAL</Text>
      <Text style={styles.pageTitle}>Mis Préstamos</Text>

      {/* Resumen numérico */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{activeCount}</Text>
          <Text style={styles.statLabel}>Activos por devolver</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: '#475569' }]}>{historyCount}</Text>
          <Text style={styles.statLabel}>Devueltos</Text>
        </View>
      </View>

      {/* Selector Activos / Historial */}
      <View style={styles.filterBar}>
        <Pressable
          style={[styles.filterBtn, filterTab === 'ACTIVOS' && styles.filterBtnActive]}
          onPress={() => setFilterTab('ACTIVOS')}
        >
          <Text style={[styles.filterText, filterTab === 'ACTIVOS' && styles.filterTextActive]}>
            Activos ({activeCount})
          </Text>
        </Pressable>

        <Pressable
          style={[styles.filterBtn, filterTab === 'HISTORIAL' && styles.filterBtnActive]}
          onPress={() => setFilterTab('HISTORIAL')}
        >
          <Text style={[styles.filterText, filterTab === 'HISTORIAL' && styles.filterTextActive]}>
            Historial ({historyCount})
          </Text>
        </Pressable>
      </View>

      {errorMsg ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : null}
    </View>
  );

  const renderLoanCard = ({ item }) => {
    const active = isLoanActive(item.estado);

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.folioText}>Folio #{String(item.id).slice(-6)}</Text>
          <View style={[styles.statusBadge, active ? styles.statusActive : styles.statusReturned]}>
            <Text
              style={[
                styles.statusText,
                active ? styles.statusTextActive : styles.statusTextReturned,
              ]}
            >
              {active ? 'ACTIVO' : 'DEVUELTO'}
            </Text>
          </View>
        </View>

        <Text style={styles.itemName}>{item.itemName}</Text>
        <Text style={styles.detailText}>
          Cantidad: <Text style={styles.bold}>{item.cantidad} unid.</Text> · Actividad:{' '}
          <Text style={styles.bold}>{item.canchaOActividad}</Text>
        </Text>
        <Text style={styles.dateText}>{formatDate(item.fecha)}</Text>

        {active ? (
          <Pressable style={styles.qrBtn} onPress={() => setQrLoan(item)}>
            <Text style={styles.qrBtnText}>Mostrar Pase QR de Devolución</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <MobileHeader />

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#E11D48" />
          <Text style={styles.loadingText}>Cargando tus préstamos...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredLoans}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderLoanCard}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor="#E11D48" />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {filterTab === 'ACTIVOS'
                ? 'No tienes préstamos activos en este momento.'
                : 'Aún no tienes historial de préstamos devueltos.'}
            </Text>
          }
        />
      )}

      {/* MODAL PASE QR DIGITAL */}
      <Modal
        visible={Boolean(qrLoan)}
        transparent
        animationType="fade"
        onRequestClose={() => setQrLoan(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.qrModalCard}>
            <View style={styles.qrHeaderBadge}>
              <Text style={styles.qrHeaderBadgeText}>PASE DIGITAL UTR · DEVOLUCIÓN</Text>
            </View>

            <Text style={styles.qrTitle}>{qrLoan?.itemName}</Text>
            <Text style={styles.qrSub}>
              {user?.nombre} · Mat. {user?.matricula}
            </Text>

            <View style={styles.qrFrame}>
              {qrPayload ? (
                <QRCode
                  value={qrPayload}
                  size={200}
                  color="#0F172A"
                  backgroundColor="#FFFFFF"
                />
              ) : null}
            </View>

            <Text style={styles.qrFolio}>ID Préstamo: {qrLoan?.id}</Text>
            <Text style={styles.qrHint}>
              Presenta este código QR al encargado de deportes para registrar la entrega del material.
            </Text>

            <Pressable style={styles.closeModalBtn} onPress={() => setQrLoan(null)}>
              <Text style={styles.closeModalBtnText}>Cerrar Pase QR</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { color: '#64748B', fontSize: 14 },
  listContent: { padding: 16, paddingBottom: 32 },
  listHeader: { marginBottom: 14 },
  eyebrow: { color: '#E11D48', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  pageTitle: { fontSize: 24, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
  },
  statNumber: { fontSize: 24, fontWeight: '900', color: '#E11D48' },
  statLabel: { fontSize: 12, color: '#64748B', fontWeight: '600', marginTop: 2 },
  filterBar: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    padding: 3,
  },
  filterBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  filterBtnActive: { backgroundColor: '#FFFFFF' },
  filterText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  filterTextActive: { color: '#0F172A', fontWeight: '800' },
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
  folioText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  statusActive: { backgroundColor: '#FEF3C7' },
  statusReturned: { backgroundColor: '#DCFCE7' },
  statusText: { fontSize: 11, fontWeight: '800' },
  statusTextActive: { color: '#B45309' },
  statusTextReturned: { color: '#15803D' },
  itemName: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  detailText: { fontSize: 13, color: '#475569', marginBottom: 4 },
  bold: { fontWeight: '700', color: '#0F172A' },
  dateText: { fontSize: 12, color: '#94A3B8' },
  qrBtn: {
    marginTop: 14,
    backgroundColor: '#0F172A',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  qrBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 32, fontSize: 14 },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  errorText: { color: '#B91C1C', fontSize: 13 },
  // Modal QR
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  qrModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
  },
  qrHeaderBadge: {
    backgroundColor: '#FFE4E6',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 12,
  },
  qrHeaderBadgeText: { color: '#E11D48', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  qrTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  qrSub: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 18, textAlign: 'center' },
  qrFrame: {
    padding: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    marginBottom: 14,
  },
  qrFolio: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  qrHint: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 18,
  },
  closeModalBtn: {
    width: '100%',
    backgroundColor: '#E11D48',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  closeModalBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});