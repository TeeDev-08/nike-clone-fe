import axios from 'axios';
import ip3country from 'ip3country';
import { useEffect, useState } from 'react';

const useGetCountry = () => {
  const [country, setCountry] = useState<string>('sg');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchCountryCode = async () => {
      ip3country.init();
      try {
        const ipResponse = await axios.get('https://api.ipify.org?format=json');
        const ip = ipResponse.data.ip;
        const geo: any = ip3country.lookupStr(ip);
        setCountry(geo.toLowerCase());
      } catch (error) {
        setError('Error fetching location data');
      } finally {
        setLoading(false);
      }
    };

    fetchCountryCode();
  }, []);

  return { country, loading, error };
};

export default useGetCountry;
