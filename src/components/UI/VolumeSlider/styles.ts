import { StyleSheet } from 'react-native';
import { widthToDP } from 'react-native-responsive-screens';

export default StyleSheet.create({
  container: {},
  sliderStyle: {
    width: widthToDP(75.7),
    alignSelf: 'center',
  },
  placeholderContainer: {
    width: widthToDP(75.7),
    alignSelf: 'center',
  },
  placeholderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  placeholderDivider: {
    flex: 1,
    height: 3.22,
    backgroundColor: '#fff',
    borderStartStartRadius: 2,
    borderEndEndRadius: 2,
  },
  placeholderText: {
    marginHorizontal: 5,
    color: '#fff',
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '400',
  },
  placeholderBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  placeholderIconText: {
    color: '#fff',
    fontSize: 31,
  },
});
